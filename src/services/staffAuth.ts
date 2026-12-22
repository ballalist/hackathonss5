import type { StaffAccount } from '../data/staffAccounts';
import type { StaffMember } from '../domain/types';
import { ApiError, DEFAULT_LATENCY_MS, type DemoHooks } from './bookingApi';
import { type KeyValueStorage, readJson, writeJson } from './storage';

export const STAFF_SESSION_STORAGE_KEY = 'spacebar.staff-session.v1';

/** สถานะเข้าสู่ระบบของฝั่งร้าน: บอกว่าตอนนี้ใครเป็นผู้ทำรายการ */
export interface StaffSession {
  staffId: string;
}

export interface StaffAuthOptions {
  accounts: StaffAccount[];
  staff: StaffMember[];
  /** ที่เก็บสถานะเข้าสู่ระบบ null = จำไว้ในหน่วยความจำจนกว่าจะปิดหน้า */
  storage: KeyValueStorage | null;
  demo?: DemoHooks;
  /** เวลาหน่วงจำลองเครือข่าย (มิลลิวินาที) การทดสอบใส่ 0 */
  latencyMs?: number;
}

/** ชื่อผู้ใช้ไม่สนตัวพิมพ์เล็กใหญ่และช่องว่างหัวท้าย เพราะแป้นมือถือมักขึ้นต้นด้วยตัวใหญ่ให้เอง */
function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

/**
 * การเข้าสู่ระบบจำลองของพนักงานและเจ้าของร้าน ทำงานในเบราว์เซอร์และคืน Promise เหมือนเรียก backend จริง
 * ตรวจชื่อผู้ใช้กับรหัสผ่านจากรายการบัญชี แล้วจำผู้ที่เข้าสู่ระบบไว้จนกว่าจะออกจากระบบ
 *
 * ไม่ใช่การยืนยันตัวตนจริง: ไม่มี server ตรวจ ผู้ที่แก้ข้อมูลในเบราว์เซอร์ของตัวเองจึงข้ามได้
 * ระบบจริงต้องย้ายการตรวจนี้ไปไว้ที่ server ส่วนหน้าจอและชั้นข้อมูลเรียกผ่าน class นี้ จึงเปลี่ยนที่เดียว
 */
export class StaffAuth {
  private session: StaffSession | null;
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
    await this.simulateNetwork();
    const wantedUsername = normalizeUsername(username);
    const account = this.options.accounts.find((candidate) => candidate.username === wantedUsername);
    const member = account ? this.findMember(account.staffId) : undefined;
    // ข้อความเดียวกันทั้งเมื่อไม่มีชื่อผู้ใช้นี้และเมื่อรหัสผ่านผิด จึงไม่บอกใบ้ว่าชื่อผู้ใช้ใดมีอยู่จริง
    if (!account || !member || account.password !== password) {
      throw new ApiError('unauthenticated', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }
    this.setSession({ staffId: member.id });
    return member;
  }

  signOut(): void {
    this.setSession(null);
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

  private async simulateNetwork(): Promise<void> {
    const latencyMs = this.options.latencyMs ?? DEFAULT_LATENCY_MS;
    if (latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, latencyMs));
    }
    if (this.options.demo?.consume('failNextRequest')) {
      throw new ApiError('network', 'เชื่อมต่อระบบไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง');
    }
  }
}
