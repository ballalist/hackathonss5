import type { BookingAction } from '../domain/bookingStatus';
import type { BookingRequestInput } from '../domain/bookingValidation';
import type { Actor, Booking } from '../domain/types';
import { toApiError } from './apiError';
import type { BookingApi, CreateBookingOptions } from './bookingApi';
import { BOOKINGS_STORAGE_KEY } from './bookingRepository';

export type LoadState = 'loading' | 'ready' | 'error';

/** สิ่งที่หน้าจอเห็นจากแหล่งข้อมูลการจอง ณ ขณะหนึ่ง (object เดิมจนกว่าข้อมูลจะเปลี่ยน) */
export interface BookingView {
  loadState: LoadState;
  loadError: string;
  /** ขาดการเชื่อมต่อกับฐานข้อมูลหลังโหลดแล้ว: ข้อมูลที่แสดงอยู่อาจไม่ใช่ล่าสุด และจะอัปเดตเองเมื่อเชื่อมต่อได้ */
  isStale: boolean;
  /**
   * รายการที่หน้าจอนี้ใช้คำนวณห้องว่างและแสดงผล
   * โหมดฐานข้อมูล: ลูกค้าได้รายการของตัวเองกับช่วงเวลาที่ไม่ว่าง (ไม่มีข้อมูลของผู้จองคนอื่น) พนักงานได้ทุกรายการ
   */
  bookings: Booking[];
  /**
   * รหัสของรายการที่เป็นของเบราว์เซอร์นี้ตามที่ฐานข้อมูลรู้: จองเอง หรือค้นหาด้วยรหัสกับเบอร์โทรสำเร็จ
   * null = แหล่งข้อมูลนี้ไม่รู้ว่ารายการไหนเป็นของใคร หน้าจอใช้รหัสที่จำไว้ในอุปกรณ์แทน (rememberedBookings)
   */
  mine: string[] | null;
}

/**
 * ประตูเดียวที่หน้าจอใช้อ่านและบันทึกการจอง มีสองแบบที่ใช้กติกาชุดเดียวกัน:
 * เก็บในเบราว์เซอร์ (LocalBookingGateway) และต่อ Cloud Firestore (services/firestore)
 */
export interface BookingGateway {
  getView(): BookingView;
  subscribe(listener: () => void): () => void;
  /** โหลดใหม่ทั้งหมด ใช้กับปุ่มลองใหม่เมื่อโหลดไม่สำเร็จ */
  reload(): Promise<void>;
  createBooking(input: BookingRequestInput, actor: Actor, options?: CreateBookingOptions): Promise<Booking>;
  applyAction(bookingId: string, action: BookingAction, expectedRevision: number, actor: Actor): Promise<Booking>;
  /** ลูกค้าค้นหาการจองของตัวเอง ต้องตรงทั้งรหัสและเบอร์โทร พบแล้วรายการนั้นจะอยู่ใน bookings ของหน้าจอนี้ */
  findByCodeAndPhone(code: string, phone: string): Promise<Booking | null>;
  /** ล้างข้อมูลตัวอย่างแล้วสร้างชุดใหม่ ใช้ได้เฉพาะข้อมูลทดลอง ไม่ใช่ข้อมูลจริงของร้าน */
  resetDemoData(): Promise<void>;
}

export const LOADING_VIEW: BookingView = {
  loadState: 'loading',
  loadError: '',
  isStale: false,
  bookings: [],
  mine: null,
};

/** ตัวช่วยของ gateway: เก็บ view ปัจจุบันและแจ้งผู้ฟังเมื่อเปลี่ยน */
export class ViewStore {
  private view: BookingView = LOADING_VIEW;
  private readonly listeners = new Set<() => void>();

  get = (): BookingView => this.view;

  set(view: BookingView): void {
    this.view = view;
    this.listeners.forEach((listener) => listener());
  }

  patch(patch: Partial<BookingView>): void {
    this.set({ ...this.view, ...patch });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

/** ส่วนของ window ที่ใช้ฟังการเปลี่ยนแปลงจากแท็บอื่น แยกไว้เพื่อให้ทดสอบได้โดยไม่มีเบราว์เซอร์ */
interface StorageEventSource {
  addEventListener(type: 'storage', listener: (event: { key: string | null }) => void): void;
}

/**
 * โหมดเก็บในเบราว์เซอร์: รายการจองทั้งชุดอยู่ใน localStorage ของเครื่องนี้ (ดู BookingApi)
 * ทุกหน้าจอของเบราว์เซอร์เดียวกันเห็นข้อมูลชุดเดียวกัน และรับการเปลี่ยนแปลงจากแท็บอื่นผ่าน storage event
 */
export class LocalBookingGateway implements BookingGateway {
  private readonly store = new ViewStore();

  constructor(
    private readonly api: BookingApi,
    events: StorageEventSource | null = typeof window === 'undefined' ? null : window,
  ) {
    events?.addEventListener('storage', (event) => {
      if (event.key === BOOKINGS_STORAGE_KEY) this.refreshFromStore();
    });
  }

  getView = this.store.get;
  subscribe = this.store.subscribe;

  async reload(): Promise<void> {
    this.store.patch({ loadState: 'loading', loadError: '' });
    try {
      const bookings = await this.api.listBookings();
      this.store.patch({ loadState: 'ready', bookings });
    } catch (error) {
      this.store.patch({ loadState: 'error', loadError: toApiError(error).message });
    }
  }

  async createBooking(input: BookingRequestInput, actor: Actor, options?: CreateBookingOptions): Promise<Booking> {
    try {
      return await this.api.createBooking(input, actor, options);
    } finally {
      this.refreshFromStore();
    }
  }

  async applyAction(
    bookingId: string,
    action: BookingAction,
    expectedRevision: number,
    actor: Actor,
  ): Promise<Booking> {
    try {
      return await this.api.applyAction(bookingId, action, expectedRevision, actor);
    } finally {
      this.refreshFromStore();
    }
  }

  findByCodeAndPhone(code: string, phone: string): Promise<Booking | null> {
    return this.api.findByCodeAndPhone(code, phone);
  }

  async resetDemoData(): Promise<void> {
    const bookings = await this.api.resetDemoData();
    this.store.patch({ loadState: 'ready', loadError: '', bookings });
  }

  /** ดึงข้อมูลล่าสุดมาแสดงทันที ทั้งหลังบันทึกสำเร็จและหลังถูกปฏิเสธ (เช่น มีคนจองตัดหน้า) */
  private refreshFromStore(): void {
    if (this.store.get().loadState !== 'ready') return;
    this.store.patch({ bookings: this.api.peekBookings() });
  }
}

/**
 * gateway ที่หน้าจอใช้ได้ตั้งแต่เปิดหน้า ก่อนจะรู้ว่าเว็บนี้ต่อฐานข้อมูลหรือเก็บในเบราว์เซอร์
 * ระหว่างรอแสดงสถานะกำลังโหลด คำขอที่เข้ามาก่อนจะรอจนเลือกแหล่งข้อมูลเสร็จแล้วจึงทำต่อ
 */
export class DeferredBookingGateway implements BookingGateway {
  private target: BookingGateway | null = null;
  /** เตรียมแหล่งข้อมูลไม่สำเร็จ: สิ่งที่หน้าจอแสดง และวิธีลองใหม่เมื่อผู้ใช้กดปุ่ม */
  private failure: { view: BookingView; retry: () => void } | null = null;
  private readonly listeners = new Set<() => void>();
  private resolveTarget!: (gateway: BookingGateway) => void;
  private readonly ready = new Promise<BookingGateway>((resolve) => {
    this.resolveTarget = resolve;
  });

  /** ต่อกับแหล่งข้อมูลจริง เรียกได้ครั้งเดียว */
  resolve(gateway: BookingGateway): void {
    if (this.target) throw new Error('DeferredBookingGateway ถูกต่อกับแหล่งข้อมูลไปแล้ว');
    this.target = gateway;
    this.failure = null;
    gateway.subscribe(this.notify);
    this.resolveTarget(gateway);
    this.notify();
  }

  /** เตรียมแหล่งข้อมูลไม่สำเร็จ: แสดงข้อความ ผู้ใช้กดลองใหม่แล้ว retry จะถูกเรียก */
  fail(message: string, retry: () => void): void {
    this.failure = { view: { ...LOADING_VIEW, loadState: 'error', loadError: message }, retry };
    this.notify();
  }

  getView = (): BookingView => this.target?.getView() ?? this.failure?.view ?? LOADING_VIEW;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  async reload(): Promise<void> {
    if (this.target) return this.target.reload();
    const failure = this.failure;
    if (!failure) return;
    this.failure = null;
    this.notify();
    failure.retry();
  }

  async createBooking(input: BookingRequestInput, actor: Actor, options?: CreateBookingOptions): Promise<Booking> {
    return (await this.ready).createBooking(input, actor, options);
  }

  async applyAction(
    bookingId: string,
    action: BookingAction,
    expectedRevision: number,
    actor: Actor,
  ): Promise<Booking> {
    return (await this.ready).applyAction(bookingId, action, expectedRevision, actor);
  }

  async findByCodeAndPhone(code: string, phone: string): Promise<Booking | null> {
    return (await this.ready).findByCodeAndPhone(code, phone);
  }

  async resetDemoData(): Promise<void> {
    return (await this.ready).resetDemoData();
  }

  private notify = (): void => {
    this.listeners.forEach((listener) => listener());
  };
}
