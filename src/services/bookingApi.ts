import type { Actor, Booking, Room, StaffMember } from '../domain/types';
import type { BusinessRules } from '../domain/businessRules';
import { findConflict } from '../domain/availability';
import { createBookingRecord, generateBookingCode } from '../domain/bookingFactory';
import { type BookingAction, BookingRuleError, applyBookingAction } from '../domain/bookingStatus';
import {
  type BookingRequestInput,
  type RuleIssue,
  normalizePhone,
  toConfirmedSelection,
  validateBookingRequest,
} from '../domain/bookingValidation';
import { toShopDateTime } from '../domain/time';
import type { BookingRepository } from './bookingRepository';

export type ApiErrorKind =
  | 'network'
  | 'validation'
  | 'conflict'
  | 'stale'
  | 'not_found'
  | 'not_allowed'
  /** ยังไม่เข้าสู่ระบบ หรือชื่อผู้ใช้กับรหัสผ่านไม่ถูกต้อง */
  | 'unauthenticated';

/** ข้อผิดพลาดจากชั้นข้อมูล แยกชนิดเพื่อให้หน้าจอเลือกข้อความและทางออกที่เหมาะสม */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly issues: RuleIssue[];

  constructor(kind: ApiErrorKind, message: string, issues: RuleIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.issues = issues;
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError('network', 'เกิดข้อผิดพลาดที่ไม่คาดคิด ลองอีกครั้ง');
}

export type DemoFlag = 'failNextRequest' | 'raceOnNextCreate';

/** ตัวช่วยสาธิต: ให้คำขอถัดไปล้มเหลว หรือมีลูกค้าอีกรายจองตัดหน้า */
export interface DemoHooks {
  consume(flag: DemoFlag): boolean;
}

export interface BookingApiOptions {
  repository: BookingRepository;
  rooms: Room[];
  staff: StaffMember[];
  rules: BusinessRules;
  clock: () => number;
  /** staffId ของผู้ที่เข้าสู่ระบบอยู่ (null = ยังไม่เข้าสู่ระบบ) รายการฝั่งร้านทำได้ในชื่อของผู้นั้นเท่านั้น */
  signedInStaffId: () => string | null;
  demo?: DemoHooks;
  /** เวลาหน่วงจำลองเครือข่าย (มิลลิวินาที) การทดสอบใส่ 0 */
  latencyMs?: number;
  random?: () => number;
}

export interface CreateBookingOptions {
  /** พนักงานบันทึกและยืนยันในขั้นตอนเดียว */
  confirmImmediately?: boolean;
  depositReceived?: boolean;
}

export const DEFAULT_LATENCY_MS = 450;

/**
 * API จำลองของระบบจอง ทำงานในเบราว์เซอร์และคืน Promise เหมือนเรียก backend จริง
 * กติกาทั้งหมดถูกตรวจซ้ำที่นี่ตอนบันทึก หน้าจอจึงไม่ใช่ด่านเดียวที่กันจองซ้อน
 */
export class BookingApi {
  constructor(private readonly options: BookingApiOptions) {}

  async listBookings(): Promise<Booking[]> {
    await this.simulateNetwork();
    return this.options.repository.load();
  }

  /** อ่านข้อมูลล่าสุดทันทีโดยไม่หน่วง ใช้รีเฟรชหน้าจอหลังบันทึก */
  peekBookings(): Booking[] {
    return this.options.repository.load();
  }

  async createBooking(
    input: BookingRequestInput,
    actor: Actor,
    createOptions: CreateBookingOptions = {},
  ): Promise<Booking> {
    await this.simulateNetwork();
    const { repository, rooms, rules, clock, random } = this.options;
    const nowMs = clock();
    const confirmImmediately = createOptions.confirmImmediately ?? false;
    this.authorizeCreate(input, actor, confirmImmediately);

    let bookings = repository.load();
    const validate = () => validateBookingRequest(input, { rooms, bookings, rules, now: toShopDateTime(nowMs) });
    let issues = validate();
    // จำลองการจองตัดหน้าเฉพาะเมื่อคำขอจริงผ่านการตรวจแล้ว คำขอที่ผิดกติกาจึงไม่ทิ้งรายการจำลองค้างไว้
    if (issues.length === 0 && this.options.demo?.consume('raceOnNextCreate')) {
      bookings = this.insertCompetingBooking(input, bookings, nowMs);
      issues = validate();
    }
    if (issues.length > 0) {
      const conflict = issues.find((item) => item.code === 'room_conflict' || item.code === 'room_buffer');
      throw new ApiError(conflict ? 'conflict' : 'validation', (conflict ?? issues[0]).message, issues);
    }

    const room = rooms.find((candidate) => candidate.id === input.roomId);
    const selection = toConfirmedSelection(input.selection);
    if (!room || !selection) {
      throw new ApiError('validation', 'ข้อมูลการจองไม่ครบ ตรวจห้องและเวลาอีกครั้ง');
    }

    const booking = createBookingRecord({
      id: generateBookingCode(new Set(bookings.map((item) => item.id)), random),
      draft: {
        roomId: room.id,
        selection,
        attendeeCount: input.attendeeCount,
        customer: input.customer,
        note: input.note,
        channel: input.channel,
      },
      room,
      rules,
      actor,
      nowMs,
      confirmImmediately,
      depositReceived: createOptions.depositReceived ?? false,
    });
    repository.save([...bookings, booking]);
    return booking;
  }

  /**
   * เปลี่ยนสถานะรายการจอง
   * expectedRevision ต้องตรงกับฉบับล่าสุด มิฉะนั้นถือว่าผู้ใช้กำลังแก้จากข้อมูลเก่า (เช่น อีกกะเพิ่งแก้ไป)
   */
  async applyAction(
    bookingId: string,
    action: BookingAction,
    expectedRevision: number,
    actor: Actor,
  ): Promise<Booking> {
    await this.simulateNetwork();
    const { repository, rules, clock } = this.options;
    const bookings = repository.load();
    const current = bookings.find((item) => item.id === bookingId);
    if (!current) {
      throw new ApiError('not_found', 'ไม่พบรายการจองนี้ อาจถูกล้างข้อมูลไปแล้ว');
    }
    if (current.revision !== expectedRevision) {
      throw new ApiError(
        'stale',
        'รายการนี้เพิ่งถูกแก้ไขจากอีกหน้าจอ ระบบโหลดข้อมูลล่าสุดให้แล้ว ตรวจสอบก่อนทำรายการอีกครั้ง',
      );
    }
    this.authorize(action, actor);

    let updated: Booking;
    try {
      updated = applyBookingAction(current, action, actor, clock(), rules);
    } catch (error) {
      if (error instanceof BookingRuleError) throw new ApiError('not_allowed', error.message);
      throw error;
    }
    repository.save(bookings.map((item) => (item.id === bookingId ? updated : item)));
    return updated;
  }

  /** ลูกค้าค้นหาการจองของตัวเอง ต้องตรงทั้งรหัสและเบอร์โทร */
  async findByCodeAndPhone(code: string, phone: string): Promise<Booking | null> {
    await this.simulateNetwork();
    const wantedCode = code.trim().toUpperCase();
    const wantedPhone = normalizePhone(phone);
    return (
      this.options.repository
        .load()
        .find((item) => item.id === wantedCode && item.customer.phone === wantedPhone) ?? null
    );
  }

  async resetDemoData(): Promise<Booking[]> {
    await this.simulateNetwork();
    return this.options.repository.reset();
  }

  private authorize(action: BookingAction, actor: Actor): void {
    if (action.type === 'cancel' && actor.kind === 'customer') return;
    const member = this.requireStaff(actor);
    if (action.type === 'owner_decide' && member.role !== 'owner') {
      throw new ApiError('not_allowed', 'เฉพาะเจ้าของร้านที่บันทึกผลตัดสินได้');
    }
  }

  /** ลูกค้าส่งได้เฉพาะคำขอจากเว็บที่รอยืนยัน ส่วนช่องทาง LINE และหน้าร้านต้องบันทึกโดยพนักงานที่ระบบรู้จัก */
  private authorizeCreate(input: BookingRequestInput, actor: Actor, confirmImmediately: boolean): void {
    if (actor.kind === 'customer') {
      if (confirmImmediately) throw new ApiError('not_allowed', 'เฉพาะพนักงานที่ยืนยันการจองได้');
      if (input.channel !== 'web') throw new ApiError('not_allowed', 'การจองจาก LINE หรือหน้าร้านต้องบันทึกโดยพนักงาน');
      return;
    }
    this.requireStaff(actor);
    if (input.channel === 'web') {
      throw new ApiError('not_allowed', 'พนักงานบันทึกได้เฉพาะการจองที่ลูกค้าแจ้งทาง LINE หรือหน้าร้าน');
    }
  }

  /**
   * ผู้ทำรายการฝั่งร้านต้องเป็นคนเดียวกับที่เข้าสู่ระบบอยู่ ไม่เชื่อชื่อที่หน้าจอส่งมา
   * พนักงานจึงอ้างเป็นเจ้าของร้านเพื่อบันทึกผลตัดสินไม่ได้ และประวัติของรายการบอกผู้ทำได้ตรง (R02, R03)
   */
  private requireStaff(actor: Actor): StaffMember {
    if (actor.kind !== 'staff') {
      throw new ApiError('not_allowed', 'รายการนี้ต้องทำโดยพนักงาน');
    }
    const signedInStaffId = this.options.signedInStaffId();
    if (signedInStaffId === null) {
      throw new ApiError('unauthenticated', 'เข้าสู่ระบบพนักงานก่อนทำรายการนี้');
    }
    const member = this.options.staff.find((candidate) => candidate.id === actor.staffId);
    if (!member) {
      throw new ApiError('not_allowed', 'ไม่พบผู้ทำรายการนี้ในระบบ ออกจากระบบแล้วเข้าใหม่อีกครั้ง');
    }
    if (member.id !== signedInStaffId) {
      throw new ApiError('not_allowed', 'ผู้ทำรายการไม่ตรงกับบัญชีที่เข้าสู่ระบบอยู่ ออกจากระบบแล้วเข้าใหม่อีกครั้ง');
    }
    return member;
  }

  /** จำลองลูกค้าอีกรายที่ได้ห้องเดียวกันไปก่อนเสี้ยววินาที เพื่อทดสอบการกันจองซ้อนตอนบันทึก */
  private insertCompetingBooking(input: BookingRequestInput, bookings: Booking[], nowMs: number): Booking[] {
    const { repository, rooms, rules, random } = this.options;
    const room = rooms.find((candidate) => candidate.id === input.roomId);
    const selection = toConfirmedSelection(input.selection);
    if (!room || !selection) return bookings;

    const slotIsFree =
      findConflict({
        roomId: room.id,
        date: selection.date,
        startMinute: selection.startMinute,
        endMinute: selection.startMinute + selection.durationMinutes,
        bookings,
        bufferMinutes: rules.bufferMinutes,
      }) === null;
    if (!slotIsFree) return bookings;

    const competitor = createBookingRecord({
      id: generateBookingCode(new Set(bookings.map((item) => item.id)), random),
      draft: {
        roomId: room.id,
        selection,
        attendeeCount: Math.min(Math.max(input.attendeeCount, 1), room.capacity),
        customer: { name: 'ลูกค้ารายอื่น (จำลอง)', phone: '0800000000', lineName: '' },
        note: 'รายการจำลองเพื่อทดสอบการกันจองซ้อน',
        channel: 'web',
      },
      room,
      rules,
      actor: { kind: 'customer' },
      nowMs,
      confirmImmediately: false,
      depositReceived: false,
    });
    const next = [...bookings, competitor];
    repository.save(next);
    return next;
  }

  private async simulateNetwork(): Promise<void> {
    const latencyMs = this.options.latencyMs ?? DEFAULT_LATENCY_MS;
    if (latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, latencyMs));
    }
    if (this.options.demo?.consume('failNextRequest')) {
      throw new ApiError('network', 'เชื่อมต่อระบบจองไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง');
    }
  }
}
