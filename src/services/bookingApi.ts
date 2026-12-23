import type { Actor, Booking, Room, StaffMember } from '../domain/types';
import type { BusinessRules } from '../domain/businessRules';
import { findConflict } from '../domain/availability';
import { createBookingRecord, generateBookingCode } from '../domain/bookingFactory';
import { type BookingAction, BookingRuleError, applyBookingAction } from '../domain/bookingStatus';
import {
  type BookingRequestInput,
  normalizePhone,
  toConfirmedSelection,
  validateBookingRequest,
} from '../domain/bookingValidation';
import { toShopDateTime } from '../domain/time';
import { ApiError, DEFAULT_LATENCY_MS, type DemoHooks, delay } from './apiError';
import { authorizeAction, authorizeCreate } from './bookingPolicy';
import type { BookingRepository } from './bookingRepository';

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

/**
 * ชั้นข้อมูลของโหมดที่เก็บรายการจองในเบราว์เซอร์ (localStorage) คืน Promise เหมือนเรียกฐานข้อมูลจริง
 * ใช้เมื่อเว็บไม่ได้ต่อกับ Cloud Firestore: ตอนพัฒนาในเครื่อง ใน Claude Artifact และในการทดสอบหน่วย
 * โหมดที่ต่อฐานข้อมูลจริงอยู่ที่ services/firestore ทั้งสองโหมดใช้กติกาชุดเดียวกันจาก domain และ bookingPolicy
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
    authorizeCreate(input, actor, confirmImmediately, this.options);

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
    authorizeAction(action, actor, this.options);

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
    if (latencyMs > 0) await delay(latencyMs);
    if (this.options.demo?.consume('failNextRequest')) {
      throw new ApiError('network', 'เชื่อมต่อระบบจองไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง');
    }
  }
}
