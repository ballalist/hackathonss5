import type { StaffAccount } from '../data/staffAccounts';
import type { StaffMember } from '../domain/types';
import { ApiError, DEFAULT_LATENCY_MS, type DemoHooks, delay } from './apiError';
import { staffKeyFor } from './firestore/bookingDoc';
import { type KeyValueStorage, readJson, writeJson } from './storage';

export const STAFF_SESSION_STORAGE_KEY = 'spacebar.staff-session.v1';

/** สถานะเข้าสู่ระบบของฝั่งร้าน: บอกว่าตอนนี้ใครเป็นผู้ทำรายการ */
export interface StaffSession {
  staffId: string;
}

/**
 * สิทธิ์ของพนักงานที่ฐานข้อมูลเป็นผู้ตรวจ (โหมดที่ต่อ Cloud Firestore ดู services/firestore/staffSessions.ts)
 * key คือค่าที่คำนวณจากชื่อผู้ใช้กับรหัสผ่าน ฐานข้อมูลเทียบกับค่าที่เก็บไว้แล้วจึงเปิดสิทธิ์ให้
 */
export interface StaffSessionRemote {
  /** โยน ApiError ชนิด unauthenticated เมื่อฐานข้อมูลไม่รับ key นี้ */
  open(staffId: string, key: string): Promise<void>;
  isOpen(staffId: string): Promise<boolean>;
  close(): Promise<void>;
}

export interface StaffAuthOptions {
  accounts: StaffAccount[];
  staff: StaffMember[];
  /** ที่เก็บสถานะเข้าสู่ระบบ null = จำไว้ในหน่วยความจำจนกว่าจะปิดหน้า */
  storage: KeyValueStorage | null;
  demo?: DemoHooks;
  /** เวลาหน่วงจำลองเครือข่ายของโหมดเก็บในเบราว์เซอร์ (มิลลิวินาที) การทดสอบใส่ 0 */
  latencyMs?: number;
  /**
   * ผู้ตรวจสิทธิ์ที่ฐานข้อมูล: คืน null เมื่อเว็บนี้เก็บข้อมูลในเบราว์เซอร์ (รหัสผ่านจึงถูกตรวจในเบราว์เซอร์)
   * โยน error เมื่อยังเชื่อมต่อฐานข้อมูลไม่ได้
   */
  remote?: () => Promise<StaffSessionRemote | null>;
}

/** ชื่อผู้ใช้ไม่สนตัวพิมพ์เล็กใหญ่และช่องว่างหัวท้าย เพราะแป้นมือถือมักขึ้นต้นด้วยตัวใหญ่ให้เอง */
function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

const WRONG_CREDENTIALS = 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';

/**
 * การเข้าสู่ระบบของพนักงานและเจ้าของร้าน จำผู้ที่เข้าสู่ระบบไว้จนกว่าจะออกจากระบบหรือปิดแท็บ
 *
 * โหมดที่ต่อฐานข้อมูล: ฐานข้อมูลเป็นผู้ตรวจรหัสผ่าน (ผ่านตัวพิสูจน์ ดู StaffSessionRemote) และตรวจสิทธิ์ซ้ำทุกครั้ง
 * ที่อ่านหรือแก้รายการจอง การแก้ข้อมูลในเบราว์เซอร์จึงข้ามไม่ได้
 * โหมดเก็บในเบราว์เซอร์: ตรวจจากรายการบัญชีในหน้าเว็บ ไม่มี server ตรวจ ผู้ที่แก้ข้อมูลในเบราว์เซอร์ของตัวเองจึงข้ามได้
 *
 * ทั้งสองโหมดใช้บัญชีสาธิตที่เปิดเผยใน README ระบบจริงต้องมีบัญชีรายคนที่ไม่เปิดเผยรหัสผ่าน
 */
export class StaffAuth {
  private session: StaffSession | null;
  /** เหตุผลที่ถูกพากลับมาหน้าเข้าสู่ระบบ ค่าว่าง = ผู้ใช้ออกจากระบบเองหรือยังไม่เคยเข้า */
  private notice = '';
  private readonly listeners = new Set<() => void>();

  constructor(private readonly options: StaffAuthOptions) {
    this.session = this.restoreSession();
  }

  getSession = (): StaffSession | null => this.session;

  /** staffId ของผู้ที่เข้าสู่ระบบอยู่ ชั้นข้อมูลใช้ตรวจสิทธิ์ของรายการฝั่งร้าน */
  currentStaffId = (): string | null => this.session?.staffId ?? null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  async signIn(username: string, password: string): Promise<StaffMember> {
    await this.failIfDemoAsked();
    const remote = await this.remote();
    const wantedUsername = normalizeUsername(username);
    const account = this.options.accounts.find((candidate) => candidate.username === wantedUsername);
    const member = account ? this.findMember(account.staffId) : undefined;

    // ข้อความเดียวกันทั้งเมื่อไม่มีชื่อผู้ใช้นี้และเมื่อรหัสผ่านผิด จึงไม่บอกใบ้ว่าชื่อผู้ใช้ใดมีอยู่จริง
    if (remote) {
      if (!account || !member) throw new ApiError('unauthenticated', WRONG_CREDENTIALS);
      await remote.open(member.id, staffKeyFor(account.username, password));
    } else {
      const latencyMs = this.options.latencyMs ?? DEFAULT_LATENCY_MS;
      if (latencyMs > 0) await delay(latencyMs);
      if (!account || !member || account.password !== password) {
        throw new ApiError('unauthenticated', WRONG_CREDENTIALS);
      }
    }
    this.notice = '';
    this.setSession({ staffId: member.id });
    return member;
  }

  signOut(): void {
    const hadSession = this.session !== null;
    this.notice = '';
    // หน้าจอและชั้นข้อมูลเลิกใช้สิทธิ์ของพนักงานก่อน แล้วจึงปิดสิทธิ์ที่ฐานข้อมูล
    this.setSession(null);
    if (hadSession) void this.closeRemote();
  }

  /** ฐานข้อมูลแจ้งว่าสิทธิ์ใช้ไม่ได้แล้ว: กลับไปหน้าเข้าสู่ระบบพร้อมเหตุผล */
  expire(): void {
    if (this.session === null) return;
    this.notice = 'หมดเวลา หรือมีการเปลี่ยนบัญชีจากแท็บอื่น เข้าสู่ระบบอีกครั้งเพื่อทำงานต่อ';
    this.setSession(null);
  }

  /** เหตุผลที่ถูกพากลับมาหน้าเข้าสู่ระบบ แสดงจนกว่าจะเข้าสู่ระบบสำเร็จ */
  getNotice = (): string => this.notice;

  private remote(): Promise<StaffSessionRemote | null> {
    return this.options.remote?.() ?? Promise.resolve(null);
  }

  private async closeRemote(): Promise<void> {
    try {
      await (await this.remote())?.close();
    } catch {
      // ยังต่อฐานข้อมูลไม่ได้: ไม่มีสิทธิ์ให้ปิด
    }
  }

  private findMember(staffId: string): StaffMember | undefined {
    return this.options.staff.find((member) => member.id === staffId);
  }

  private setSession(session: StaffSession | null): void {
    this.session = session;
    const { storage } = this.options;
    if (session) {
      writeJson(storage, STAFF_SESSION_STORAGE_KEY, session);
    } else {
      this.forgetStoredSession();
    }
    this.listeners.forEach((listener) => listener());
  }

  /** อ่านสถานะที่เก็บไว้ตอนเปิดหน้า ใช้ได้เมื่อยังชี้ไปที่ผู้ทำรายการซึ่งมีบัญชีอยู่ มิฉะนั้นทิ้ง */
  private restoreSession(): StaffSession | null {
    const stored = readJson(this.options.storage, STAFF_SESSION_STORAGE_KEY);
    if (stored === null) return null;

    const staffId = typeof stored === 'object' ? (stored as Partial<StaffSession>).staffId : undefined;
    const hasAccount = this.options.accounts.some((account) => account.staffId === staffId);
    if (typeof staffId === 'string' && hasAccount && this.findMember(staffId)) return { staffId };

    this.forgetStoredSession();
    return null;
  }

  private forgetStoredSession(): void {
    try {
      this.options.storage?.removeItem(STAFF_SESSION_STORAGE_KEY);
    } catch {
      // ที่เก็บถูกปิดกั้น: สถานะในหน่วยความจำถูกล้างแล้ว จึงออกจากระบบได้ตามปกติ
    }
  }

  /** ตัวช่วยสาธิต: ให้คำขอถัดไปล้มเหลวเหมือนเครือข่ายขัดข้อง */
  private async failIfDemoAsked(): Promise<void> {
    if (this.options.demo?.consume('failNextRequest')) {
      const latencyMs = this.options.latencyMs ?? DEFAULT_LATENCY_MS;
      if (latencyMs > 0) await delay(latencyMs);
      throw new ApiError('network', 'เชื่อมต่อระบบไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง');
    }
  }
}
