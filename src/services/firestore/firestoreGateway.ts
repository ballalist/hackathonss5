import {
  type DocumentData,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type Transaction,
  type Unsubscribe,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import type { BusinessRules } from '../../domain/businessRules';
import { createBookingRecord, generateBookingCode } from '../../domain/bookingFactory';
import {
  type BookingAction,
  BookingRuleError,
  applyBookingAction,
  includesLatestChange,
} from '../../domain/bookingStatus';
import {
  type BookingRequestInput,
  normalizePhone,
  toConfirmedSelection,
  validateBookingRequest,
} from '../../domain/bookingValidation';
import { addDays, toShopDateTime } from '../../domain/time';
import type { Actor, Booking, ConfirmedTimeSelection, IsoDate, Room, StaffMember } from '../../domain/types';
import { ApiError, DEFAULT_LATENCY_MS, type DemoHooks, delay } from '../apiError';
import type { CreateBookingOptions } from '../bookingApi';
import { type BookingGateway, LOADING_VIEW, ViewStore } from '../bookingGateway';
import { authorizeAction, authorizeCreate } from '../bookingPolicy';
import { fromBookingDoc, isSandboxSpace, lookupIdFor, toBookingDoc, toBookingUpdate } from './bookingDoc';
import { NETWORK_MESSAGE, UNCONFIRMED_MESSAGE, firebaseErrorCode, isPermissionDenied, toNetworkError } from './errors';
import { type SpaceRefs, expiryFields, spaceRefs } from './refs';
import {
  type CellGrid,
  type RoomDay,
  buildBusyPlaceholders,
  cellGridFor,
  cellsFor,
  isAnyTaken,
  parseRoomDay,
  roomDayId,
} from './roomDay';
import { insertCompetitor, seedSandbox } from './sandboxData';
import { AlreadySaved, type Saving, findSavedBooking } from './saving';

export interface FirestoreGatewayOptions {
  db: Firestore;
  /** uid ของเบราว์เซอร์นี้ (เข้าสู่ระบบแบบไม่ระบุตัวตน) ใช้บอกว่ารายการไหนเป็นของผู้ใช้คนนี้ */
  uid: string;
  /** พื้นที่ข้อมูล: ข้อมูลจริงของร้าน หรือพื้นที่ทดลอง (ดู bookingDoc.ts) */
  space: string;
  rooms: Room[];
  staff: StaffMember[];
  rules: BusinessRules;
  /** เวลาร้าน อาจเป็นเวลาจำลองเมื่ออยู่ในพื้นที่ทดลอง */
  clock: () => number;
  /** เวลาจริง ใช้กำหนดวันหมดอายุของข้อมูลทดลอง */
  realClock?: () => number;
  signedInStaffId: () => string | null;
  /** แจ้งเมื่อมีการเข้าหรือออกจากระบบพนักงาน เพื่อเปิดหรือปิดการอ่านรายการจองทั้งหมด */
  subscribeStaff: (listener: () => void) => () => void;
  /** ฐานข้อมูลปฏิเสธรายการของพนักงาน: ตรวจว่าสิทธิ์ยังอยู่ไหม คืน false = หมดอายุแล้ว */
  isStaffSessionOpen?: (staffId: string) => Promise<boolean>;
  onStaffSessionLost?: () => void;
  /** ตัวช่วยสาธิต ใช้ได้เฉพาะพื้นที่ทดลอง */
  demo?: DemoHooks;
  /** ข้อมูลตัวอย่างของพื้นที่ทดลองที่เพิ่งสร้าง */
  createSeed?: () => Booking[];
  /** ขอชื่อพื้นที่ทดลองใหม่เมื่อผู้ใช้ล้างข้อมูล */
  renewSpace?: () => string;
  random?: () => number;
  /** รอข้อมูลชุดแรกจากฐานข้อมูลนานสุดเท่านี้ก่อนแจ้งว่าเชื่อมต่อไม่สำเร็จ */
  loadTimeoutMs?: number;
  /** รอผลการบันทึกนานสุดเท่านี้ก่อนแจ้งว่าการเชื่อมต่อขาด */
  saveTimeoutMs?: number;
}

const CONFLICT_FALLBACK = 'ห้องนี้เพิ่งมีการจองช่วงเวลานี้ เลือกเวลาอื่นหรือห้องอื่น';
const DENIED_MESSAGE = 'ฐานข้อมูลไม่รับรายการนี้ โหลดหน้านี้ใหม่แล้วลองอีกครั้ง';
const NOT_FOUND_MESSAGE = 'ไม่พบรายการจองนี้ อาจถูกล้างข้อมูลไปแล้ว';
const LOAD_FAILED_MESSAGE = 'โหลดข้อมูลการจองจากฐานข้อมูลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง';

/** พนักงานเห็นรายการย้อนหลังเท่านี้วัน เพื่อไม่ให้การเปิดหน้าอ่านรายการเก่าทั้งหมดทุกครั้ง */
const STAFF_HISTORY_DAYS = 90;
/** ตารางห้องว่างเริ่มอ่านจากเมื่อวาน (เผื่อเวลาของเครื่องคลาดข้ามวัน) */
const AVAILABILITY_LOOKBACK_DAYS = 1;
/** จำนวนครั้งที่บันทึกเมื่อกติกาของฐานข้อมูลไม่รับ (ดู commit) */
const WRITE_ATTEMPTS = 5;
/** ก่อนลองใหม่รอแบบสุ่มไม่เกินเท่านี้คูณจำนวนครั้งที่ลองไปแล้ว คำขอที่ชนกันจึงไม่กลับมาชนกันอีกพร้อมกัน */
const RETRY_SPREAD_MS = 150;
/** บันทึกนานเกินเท่านี้ถือว่าการเชื่อมต่อขาด (SDK ลองใหม่เองจนครบอาจใช้เวลาเกินหนึ่งนาที) */
const SAVE_TIMEOUT_MS = 20_000;

/**
 * นำการเปลี่ยนแปลงตั้งแต่ครั้งก่อนมาใส่ในชุดข้อมูล (ไม่ล้างทั้งชุด)
 * รายการที่เพิ่งบันทึกจากหน้านี้จึงไม่หายไปชั่วขณะระหว่างรอฐานข้อมูลส่งฉบับเดียวกันกลับมา
 */
function applyChanges<T>(
  snapshot: QuerySnapshot,
  target: Map<string, T>,
  parse: (data: DocumentData) => T | null,
  isOutdated: (incoming: T, current: T) => boolean = () => false,
): void {
  for (const change of snapshot.docChanges()) {
    const { id } = change.doc;
    const incoming = change.type === 'removed' ? null : parse(change.doc.data());
    const current = target.get(id);
    if (incoming === null) target.delete(id);
    else if (current === undefined || !isOutdated(incoming, current)) target.set(id, incoming);
  }
}

/** ฉบับที่มาถึงเก่ากว่าฉบับที่หน้านี้เพิ่งบันทึก: ฐานข้อมูลกำลังจะส่งฉบับใหม่ตามมา ไม่ต้องย้อนกลับไปแสดงของเก่า */
function isOlderRevision(incoming: Booking, current: Booking): boolean {
  return incoming.revision < current.revision;
}

/**
 * โหมดฐานข้อมูล: รายการจองอยู่ใน Cloud Firestore ทุกอุปกรณ์เห็นข้อมูลชุดเดียวกันและอัปเดตเองเมื่อมีการเปลี่ยนแปลง
 *
 * - ลูกค้าอ่านได้เฉพาะรายการของตัวเอง กับตารางห้องว่างซึ่งไม่มีข้อมูลของผู้จอง พนักงานที่เข้าสู่ระบบอ่านได้ทุกรายการ
 * - การจองและการคืนห้องเขียนรายการจองกับตารางห้องว่างพร้อมกันใน transaction เดียว
 *   คำขอสองรายการที่ขอช่วงเวลาเดียวกันจึงสำเร็จได้รายการเดียว
 * - กติกาชุดเดียวกับโหมดเก็บในเบราว์เซอร์ถูกตรวจที่นี่ก่อนส่ง และ firestore.rules ตรวจซ้ำที่ฐานข้อมูล
 */
export class FirestoreBookingGateway implements BookingGateway {
  private readonly store = new ViewStore();
  private readonly grid: CellGrid;
  private space: string;
  private refs: SpaceRefs;
  /** เพิ่มทุกครั้งที่เปิดการฟังชุดใหม่ ข้อมูลจากชุดเก่าที่มาถึงทีหลังจะถูกทิ้ง */
  private generation = 0;
  private subscriptions: Unsubscribe[] = [];
  private staffSubscription: Unsubscribe | null = null;
  private readonly grantSubscriptions = new Map<string, Unsubscribe>();
  private loadTimer: ReturnType<typeof setTimeout> | null = null;

  /** ข้อมูลจากฐานข้อมูล แยกตามที่มา (key ของรายการจองคือชื่อเอกสาร ไม่ใช่รหัสการจองที่ลูกค้าเห็น) */
  private readonly days = new Map<string, RoomDay>();
  private readonly own = new Map<string, Booking>();
  private readonly granted = new Map<string, Booking>();
  /** ทุกรายการของร้าน มีข้อมูลเฉพาะเมื่อพนักงานเข้าสู่ระบบ */
  private readonly staffAll = new Map<string, Booking>();
  private readonly pendingGrants = new Set<string>();
  private loaded = { days: false, own: false, grants: false, staff: false };
  private failure = '';
  /** ขาดการเชื่อมต่อหลังโหลดข้อมูลแล้ว */
  private isStale = false;
  private bidByCode = new Map<string, string>();
  /** รายการที่ส่งแล้วแต่การเชื่อมต่อขาดก่อนรู้ผล กดส่งคำขอเดิมซ้ำจะทำต่อจากรายการนี้ */
  private readonly unanswered = new Map<string, Saving>();
  /** วันแรกของตารางห้องว่างที่กำลังอ่าน ค่าว่าง = ยังไม่ได้เริ่มอ่าน */
  private windowStart: IsoDate = '';

  constructor(private readonly options: FirestoreGatewayOptions) {
    this.space = options.space;
    this.refs = spaceRefs(options.db, options.space);
    this.grid = cellGridFor(options.rules);
  }

  getView = this.store.get;
  subscribe = this.store.subscribe;

  /** เริ่มอ่านข้อมูล เรียกครั้งเดียวหลังสร้าง */
  start(): void {
    this.options.subscribeStaff(() => this.syncStaffAccess());
    void this.open();
  }

  /** เวลาร้าน (จริงหรือจำลอง) เปลี่ยนวัน: ขยับช่วงวันที่ที่อ่านให้ตรง */
  syncClock(): void {
    if (this.windowStart !== '' && this.windowStart !== this.availabilityStart()) void this.open();
  }

  async reload(): Promise<void> {
    if (this.options.demo?.consume('failNextRequest')) {
      this.close();
      this.store.set(LOADING_VIEW);
      await delay(DEFAULT_LATENCY_MS);
      this.failure = NETWORK_MESSAGE;
      this.publish();
      return;
    }
    await this.open();
  }

  async createBooking(
    input: BookingRequestInput,
    actor: Actor,
    createOptions: CreateBookingOptions = {},
  ): Promise<Booking> {
    await this.failIfDemoAsked();
    const { rooms, rules, clock, random, uid } = this.options;
    const nowMs = clock();
    const confirmImmediately = createOptions.confirmImmediately ?? false;
    authorizeCreate(input, actor, confirmImmediately, this.options);

    const { space, refs } = this;
    const resume = () => this.resumeSaving([space, actor, input, createOptions], () => refs.newBooking().id);
    let saving = resume();
    const arrived = this.own.get(saving.bid) ?? this.staffAll.get(saving.bid);
    if (arrived) {
      this.unanswered.delete(saving.request);
      if (arrived.blocksAvailability) return arrived;
      // รายการนั้นมาถึงหน้าจอแล้วและถูกยกเลิกไปแล้ว ผู้ใช้จึงกำลังจองใหม่ ไม่ได้กดส่งคำขอเดิมซ้ำ
      saving = resume();
    }
    const { bid } = saving;

    // ตรวจด้วยกติกาชุดเดียวกับหน้าจอ กับข้อมูลล่าสุดที่มี เพื่อให้ได้ข้อความที่บอกวิธีแก้
    const rejectIfInvalid = () => {
      const issues = validateBookingRequest(input, {
        rooms,
        bookings: this.store.get().bookings,
        rules,
        now: toShopDateTime(nowMs),
      });
      const conflict = issues.find((item) => item.code === 'room_conflict' || item.code === 'room_buffer');
      if (conflict) throw new ApiError('conflict', conflict.message, issues);
      if (issues.length > 0) throw new ApiError('validation', issues[0].message, issues);
    };

    rejectIfInvalid();
    const room = rooms.find((candidate) => candidate.id === input.roomId);
    const selection = toConfirmedSelection(input.selection);
    if (!room || !selection) {
      throw new ApiError('validation', 'ข้อมูลการจองไม่ครบ ตรวจห้องและเวลาอีกครั้ง');
    }

    // จำลองการจองตัดหน้าหลังคำขอผ่านการตรวจของหน้าจอแล้ว: transaction ข้างล่างต้องเป็นฝ่ายพบว่าห้องไม่ว่าง
    if (this.options.demo?.consume('raceOnNextCreate')) await this.simulateCompetitor(input, room, selection, nowMs);

    const bookingRef = refs.booking(bid);
    const expiry = this.expiry();

    const prepare = () => {
      // สุ่มรหัสใหม่ทุกครั้งที่ลอง: หน้าเว็บอ่านไม่ได้ว่ารหัสไหนมีผู้ใช้แล้ว (กันการไล่เดา) รู้เมื่อฐานข้อมูลไม่รับ
      const booking = createBookingRecord({
        id: generateBookingCode(new Set(), random),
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
      const data = toBookingDoc(booking, { space, ownerUid: actor.kind === 'customer' ? uid : '' });
      const dayRef = refs.roomDay(booking.roomId, booking.date);
      const cells = cellsFor(booking, this.grid);

      return async (transaction: Transaction) => {
        const current = parseRoomDay((await transaction.get(dayRef)).data()) ?? {
          roomId: booking.roomId,
          date: booking.date,
          taken: [],
        };
        const saved = await findSavedBooking(transaction, bookingRef, saving);
        if (saved) throw new AlreadySaved({ booking: saved, day: current });
        if (isAnyTaken(current, cells)) {
          if (space === this.space) this.days.set(dayRef.id, current);
          throw new ApiError('conflict', CONFLICT_FALLBACK);
        }
        const day: RoomDay = { ...current, taken: [...current.taken, ...cells] };
        transaction.set(bookingRef, { ...data, sAt: serverTimestamp(), ...expiry });
        transaction.set(dayRef, { ...day, lastOp: 'claim', lastBid: bid, sAt: serverTimestamp(), ...expiry });
        transaction.set(refs.code(booking.id), { bid, ...expiry });
        transaction.set(refs.lookup(data.lookupId), { bid, ...expiry });
        saving.sent.push(booking);
        return { booking, day };
      };
    };

    try {
      const { booking, day } = await this.commit(actor, saving, prepare);
      if (space === this.space) {
        this.days.set(roomDayId(day.roomId, day.date), day);
        if (actor.kind === 'customer') this.own.set(bid, booking);
        else if (this.staffSubscription) this.staffAll.set(bid, booking);
        this.publish();
      }
      return booking;
    } catch (error) {
      if (error instanceof ApiError && error.kind === 'conflict') {
        // แสดงตารางห้องล่าสุดก่อน แล้วอธิบายด้วยข้อความเดียวกับที่หน้าจอใช้เมื่อเห็นว่าห้องไม่ว่าง
        this.publish();
        rejectIfInvalid();
      }
      throw error;
    }
  }

  async applyAction(
    bookingId: string,
    action: BookingAction,
    expectedRevision: number,
    actor: Actor,
  ): Promise<Booking> {
    await this.failIfDemoAsked();
    const { rules, clock } = this.options;
    const { space, refs } = this;
    const bid = this.bidByCode.get(bookingId);
    if (!bid) throw new ApiError('not_found', NOT_FOUND_MESSAGE);
    const saving = this.resumeSaving([bid, actor, action, expectedRevision], () => bid);
    const bookingRef = refs.booking(bid);
    const expiry = this.expiry();

    const prepare = () => async (transaction: Transaction) => {
      const current = fromBookingDoc((await transaction.get(bookingRef)).data());
      if (!current) throw new ApiError('not_found', NOT_FOUND_MESSAGE);
      if (current.revision !== expectedRevision) {
        if (saving.sent.some((sent) => includesLatestChange(current, sent))) {
          throw new AlreadySaved({ updated: current, day: null });
        }
        if (space === this.space) this.remember(bid, current);
        throw new ApiError(
          'stale',
          'รายการนี้เพิ่งถูกแก้ไขจากอีกหน้าจอ ระบบโหลดข้อมูลล่าสุดให้แล้ว ตรวจสอบก่อนทำรายการอีกครั้ง',
        );
      }
      authorizeAction(action, actor, this.options);
      const updated = this.applyRules(current, action, actor, clock(), rules);

      // คืนห้อง: ลบช่องของรายการนี้ออกจากตารางห้องว่างใน transaction เดียวกับการเปลี่ยนสถานะ
      const releases = current.blocksAvailability && !updated.blocksAvailability;
      const dayRef = refs.roomDay(current.roomId, current.date);
      const currentDay = releases ? parseRoomDay((await transaction.get(dayRef)).data()) : null;

      transaction.update(bookingRef, { ...toBookingUpdate(updated), sAt: serverTimestamp() });
      saving.sent.push(updated);
      if (!currentDay) return { updated, day: null };

      const cells = cellsFor(current, this.grid);
      const day: RoomDay = { ...currentDay, taken: currentDay.taken.filter((cell) => !cells.includes(cell)) };
      transaction.set(dayRef, { ...day, lastOp: 'release', lastBid: bid, sAt: serverTimestamp(), ...expiry });
      return { updated, day };
    };

    const { updated, day } = await this.commit(actor, saving, prepare);
    if (space === this.space) {
      if (day) this.days.set(roomDayId(day.roomId, day.date), day);
      this.remember(bid, updated);
    }
    return updated;
  }

  /**
   * ค้นหาด้วยรหัสการจองกับเบอร์โทร: ทั้งสองค่ารวมกันเป็นชื่อเอกสารที่ชี้ไปยังรายการจอง
   * พบแล้วระบบบันทึกสิทธิ์อ่านรายการนั้นให้เบราว์เซอร์นี้ จึงติดตามสถานะและยกเลิกได้เหมือนรายการที่จองเอง
   */
  async findByCodeAndPhone(code: string, phone: string): Promise<Booking | null> {
    await this.failIfDemoAsked();
    const { db, uid } = this.options;
    const { space, refs } = this;
    const lookupId = lookupIdFor(space, code.trim().toUpperCase(), normalizePhone(phone));

    try {
      const bid: unknown = (await getDoc(refs.lookup(lookupId))).data()?.bid;
      if (typeof bid !== 'string' || bid === '') return null;

      const known = this.own.get(bid) ?? this.granted.get(bid);
      if (known) return known;

      // ใช้ transaction เพราะต้องรู้ผลจากฐานข้อมูลก่อนไปต่อ (การเขียนธรรมดาจะรอเงียบ ๆ เมื่อออฟไลน์)
      await runTransaction(db, async (transaction) => {
        transaction.set(refs.grant(uid, bid), { uid, bid, lookupId, sAt: serverTimestamp(), ...this.expiry() });
      });
      const booking = fromBookingDoc((await getDoc(refs.booking(bid))).data());
      if (booking && space === this.space) {
        this.granted.set(bid, booking);
        this.publish();
      }
      return booking;
    } catch (error) {
      if (isPermissionDenied(error)) throw new ApiError('not_allowed', DENIED_MESSAGE);
      throw toNetworkError(error);
    }
  }

  async resetDemoData(): Promise<void> {
    await this.failIfDemoAsked();
    if (!isSandboxSpace(this.space) || !this.options.renewSpace) {
      throw new ApiError('not_allowed', 'ล้างข้อมูลได้เฉพาะข้อมูลทดลอง ไม่ใช่ข้อมูลจริงของร้าน');
    }
    this.space = this.options.renewSpace();
    this.refs = spaceRefs(this.options.db, this.space);
    await this.open();
    const view = this.store.get();
    if (view.loadState === 'error') throw new ApiError('network', view.loadError);
  }

  /** หยุดฟังทั้งหมดและทิ้งข้อมูลที่ถืออยู่ */
  close(): void {
    this.generation += 1;
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
    this.subscriptions = [];
    this.stopStaffAccess();
    this.grantSubscriptions.forEach((unsubscribe) => unsubscribe());
    this.grantSubscriptions.clear();
    if (this.loadTimer) clearTimeout(this.loadTimer);
    this.loadTimer = null;
    this.days.clear();
    this.own.clear();
    this.granted.clear();
    this.pendingGrants.clear();
    this.loaded = { days: false, own: false, grants: false, staff: false };
    this.failure = '';
    this.isStale = false;
    this.windowStart = '';
  }

  /** คำขอเดิมที่เคยส่งแต่ไม่รู้ผลทำต่อจากของเดิม คำขออื่นเริ่มใหม่ */
  private resumeSaving(request: unknown, createBid: () => string): Saving {
    const key = JSON.stringify(request);
    return this.unanswered.get(key) ?? { request: key, bid: createBid(), sent: [] };
  }

  /**
   * บันทึกให้รู้ผลภายในเวลาที่กำหนด
   * การเชื่อมต่อขาดหลังส่งไปแล้ว ผลเป็นได้ทั้งบันทึกแล้วและยังไม่ได้บันทึก จึงแจ้งตามนั้นและจำรายการไว้ให้กดส่งซ้ำได้
   */
  private async commit<T>(
    actor: Actor,
    saving: Saving,
    prepare: () => (transaction: Transaction) => Promise<T>,
  ): Promise<T> {
    let hasGivenUp = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        hasGivenUp = true;
        reject(new ApiError('network', NETWORK_MESSAGE));
      }, this.options.saveTimeoutMs ?? SAVE_TIMEOUT_MS);
    });

    try {
      const outcome = await Promise.race([this.saveUntilAccepted(actor, prepare, () => hasGivenUp), timeout]);
      this.unanswered.delete(saving.request);
      return outcome;
    } catch (error) {
      const lastSent = saving.sent.at(-1);
      if (lastSent && error instanceof ApiError && error.kind === 'network') {
        this.unanswered.set(saving.request, saving);
        throw new ApiError('unconfirmed', UNCONFIRMED_MESSAGE, [], lastSent);
      }
      this.unanswered.delete(saving.request);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * บันทึก และลองใหม่เมื่อกติกาของฐานข้อมูลไม่รับ
   * นอกจากข้อมูลผิดกติกา ยังเกิดได้เมื่อมีผู้อื่นบันทึกห้องและวันเดียวกันแทรกเข้ามาพอดี หรือรหัสการจองที่สุ่มได้มีผู้ใช้แล้ว
   * รอบถัดไปอ่านข้อมูลล่าสุดและสุ่มรหัสใหม่ จึงสำเร็จหรือได้เหตุผลที่บอกผู้ใช้ได้ เช่น ห้องเพิ่งถูกจอง
   */
  private async saveUntilAccepted<T>(
    actor: Actor,
    prepare: () => (transaction: Transaction) => Promise<T>,
    hasGivenUp: () => boolean,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      const write = prepare();
      try {
        return await runTransaction(this.options.db, async (transaction) => {
          const outcome = await write(transaction);
          // แจ้งผู้ใช้ไปแล้วว่าไม่สำเร็จหรือยังไม่รู้ผล รอบที่ยังทำงานอยู่หรือ SDK เริ่มเองหลังจากนั้นต้องไม่บันทึก
          if (hasGivenUp()) throw new ApiError('network', NETWORK_MESSAGE);
          return outcome;
        });
      } catch (error) {
        if (error instanceof AlreadySaved) return error.outcome as T;
        if (!isPermissionDenied(error)) throw toNetworkError(error);
        await this.requireOpenStaffSession(actor);
        if (attempt === WRITE_ATTEMPTS) throw new ApiError('not_allowed', DENIED_MESSAGE);
        await delay(Math.random() * RETRY_SPREAD_MS * attempt);
      }
    }
  }

  private realNowMs(): number {
    return (this.options.realClock ?? Date.now)();
  }

  private expiry() {
    return expiryFields(this.space, this.realNowMs());
  }

  private availabilityStart(): IsoDate {
    return addDays(toShopDateTime(this.options.clock()).date, -AVAILABILITY_LOOKBACK_DAYS);
  }

  /** ตัวช่วยสาธิต: ให้คำขอถัดไปล้มเหลวเหมือนเครือข่ายขัดข้อง */
  private async failIfDemoAsked(): Promise<void> {
    if (!this.options.demo?.consume('failNextRequest')) return;
    await delay(DEFAULT_LATENCY_MS);
    throw new ApiError('network', NETWORK_MESSAGE);
  }

  private applyRules(
    booking: Booking,
    action: BookingAction,
    actor: Actor,
    nowMs: number,
    rules: BusinessRules,
  ): Booking {
    try {
      return applyBookingAction(booking, action, actor, nowMs, rules);
    } catch (error) {
      if (error instanceof BookingRuleError) throw new ApiError('not_allowed', error.message);
      throw error;
    }
  }

  private async simulateCompetitor(
    input: BookingRequestInput,
    room: Room,
    selection: ConfirmedTimeSelection,
    nowMs: number,
  ): Promise<void> {
    if (!isSandboxSpace(this.space)) return;
    const competitor = createBookingRecord({
      id: generateBookingCode(new Set(this.bidByCode.keys()), this.options.random),
      draft: {
        roomId: room.id,
        selection,
        attendeeCount: input.attendeeCount,
        customer: { name: 'ลูกค้ารายอื่น (จำลอง)', phone: '0800000000', lineName: '' },
        note: 'รายการจำลองเพื่อทดสอบการกันจองซ้อน',
        channel: 'web',
      },
      room,
      rules: this.options.rules,
      actor: { kind: 'customer' },
      nowMs,
      confirmImmediately: false,
      depositReceived: false,
    });
    try {
      await insertCompetitor(this.sandboxContext(), competitor);
    } catch (error) {
      throw toNetworkError(error);
    }
  }

  private sandboxContext() {
    return { db: this.options.db, space: this.space, grid: this.grid, nowMs: this.realNowMs() };
  }

  /** เปิดการฟังชุดใหม่ เสร็จเมื่อข้อมูลชุดแรกมาครบหรือโหลดไม่สำเร็จ */
  private async open(): Promise<void> {
    this.close();
    const generation = this.generation;
    const isCurrent = () => generation === this.generation;
    this.store.set(LOADING_VIEW);

    const { uid, createSeed } = this.options;
    const { refs } = this;
    try {
      if (isSandboxSpace(this.space) && createSeed) await seedSandbox(this.sandboxContext(), createSeed);
    } catch (error) {
      if (isCurrent()) this.failLoading(error);
      return;
    }
    if (!isCurrent()) return;

    const listen = (source: Query, onData: (snapshot: QuerySnapshot) => void): Unsubscribe =>
      onSnapshot(
        source,
        { includeMetadataChanges: true },
        (snapshot) => {
          if (!isCurrent()) return;
          onData(snapshot);
          this.publish();
        },
        (error) => {
          if (isCurrent()) this.failLoading(error);
        },
      );
    // ข้อมูลชุดแรกนับว่าครบเมื่อฐานข้อมูลยืนยันแล้วเท่านั้น ผลจากหน่วยความจำตอนออฟไลน์จะทำให้เห็นห้องว่างเกินจริง
    const isFromServer = (snapshot: QuerySnapshot) => !snapshot.metadata.fromCache;

    this.windowStart = this.availabilityStart();
    this.subscriptions = [
      listen(query(refs.roomDays, where('date', '>=', this.windowStart)), (snapshot) => {
        applyChanges(snapshot, this.days, parseRoomDay);
        this.loaded.days ||= isFromServer(snapshot);
        // เคยได้ข้อมูลครบแล้วกลับมาเป็นข้อมูลจากหน่วยความจำ = ขาดการเชื่อมต่อ
        this.isStale = this.loaded.days && !isFromServer(snapshot);
      }),
      listen(query(refs.bookings, where('ownerUid', '==', uid)), (snapshot) => {
        applyChanges(snapshot, this.own, fromBookingDoc, isOlderRevision);
        this.loaded.own ||= isFromServer(snapshot);
      }),
      listen(query(refs.grants, where('uid', '==', uid)), (snapshot) => {
        snapshot.forEach((grant) => {
          const bid: unknown = grant.data().bid;
          if (typeof bid === 'string' && bid !== '') this.followGranted(refs, bid, isCurrent);
        });
        this.loaded.grants ||= isFromServer(snapshot);
      }),
    ];
    this.syncStaffAccess();

    this.loadTimer = setTimeout(() => {
      if (isCurrent() && this.store.get().loadState === 'loading') this.failLoading('timeout');
    }, this.options.loadTimeoutMs ?? 15_000);

    await this.settled();
  }

  /** รอจนหน้าจอพ้นสถานะกำลังโหลด */
  private settled(): Promise<void> {
    if (this.store.get().loadState !== 'loading') return Promise.resolve();
    return new Promise((resolve) => {
      const stop = this.store.subscribe(() => {
        if (this.store.get().loadState === 'loading') return;
        stop();
        resolve();
      });
    });
  }

  /** การฟังที่ล้มเหลวจะไม่ส่งข้อมูลอีก จึงหยุดทั้งชุดแล้วให้ผู้ใช้กดโหลดใหม่ */
  private failLoading(error: unknown): void {
    console.error('[spacebar] อ่านข้อมูลการจองไม่สำเร็จ', firebaseErrorCode(error) || error);
    this.close();
    this.failure = LOAD_FAILED_MESSAGE;
    this.publish();
  }

  /** ติดตามรายการที่เบราว์เซอร์นี้ได้สิทธิ์จากการค้นหาด้วยรหัสกับเบอร์โทร */
  private followGranted(refs: SpaceRefs, bid: string, isCurrent: () => boolean): void {
    if (this.grantSubscriptions.has(bid)) return;
    // รอเฉพาะสิทธิ์ที่มีอยู่แล้วตอนเปิดหน้า สิทธิ์ที่เพิ่งได้จากการค้นหาไม่ทำให้ทั้งหน้ากลับไปเป็นกำลังโหลด
    if (!this.loaded.grants) this.pendingGrants.add(bid);
    const settle = () => {
      this.pendingGrants.delete(bid);
      this.publish();
    };
    this.grantSubscriptions.set(
      bid,
      onSnapshot(
        refs.booking(bid),
        (snapshot) => {
          if (!isCurrent()) return;
          const booking = fromBookingDoc(snapshot.data());
          const current = this.granted.get(bid);
          if (!booking) this.granted.delete(bid);
          else if (!current || !isOlderRevision(booking, current)) this.granted.set(bid, booking);
          settle();
        },
        () => {
          // อ่านไม่ได้แล้ว (เช่น รายการถูกลบ): ไม่ให้รายการเดียวทำให้ทั้งหน้าโหลดไม่สำเร็จ
          if (isCurrent()) settle();
        },
      ),
    );
  }

  /** เปิดการอ่านรายการจองทั้งหมดเมื่อพนักงานเข้าสู่ระบบ และปิดพร้อมทิ้งข้อมูลนั้นทันทีเมื่อออกจากระบบ */
  private syncStaffAccess(): void {
    if (this.windowStart === '') return;
    const signedIn = this.options.signedInStaffId() !== null;
    if (signedIn === (this.staffSubscription !== null)) return;

    if (!signedIn) {
      this.stopStaffAccess();
      this.publish();
      return;
    }

    const generation = this.generation;
    const since = addDays(toShopDateTime(this.options.clock()).date, -STAFF_HISTORY_DAYS);
    this.staffSubscription = onSnapshot(
      query(this.refs.bookings, where('date', '>=', since)),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (generation !== this.generation || !this.staffSubscription) return;
        applyChanges(snapshot, this.staffAll, fromBookingDoc, isOlderRevision);
        this.loaded.staff ||= !snapshot.metadata.fromCache;
        this.publish();
      },
      (error) => {
        if (generation !== this.generation || !this.staffSubscription) return;
        if (!isPermissionDenied(error)) {
          this.failLoading(error);
          return;
        }
        // สิทธิ์ของพนักงานหมดอายุหรือถูกปิดจากแท็บอื่น: กลับไปหน้าเข้าสู่ระบบ
        this.stopStaffAccess();
        this.options.onStaffSessionLost?.();
        this.publish();
      },
    );
    this.publish();
  }

  private stopStaffAccess(): void {
    this.staffSubscription?.();
    this.staffSubscription = null;
    this.staffAll.clear();
    this.loaded.staff = false;
  }

  /** เก็บรายการฉบับล่าสุดลงในชุดที่หน้าจอนี้อ่านได้ แล้วแจ้งหน้าจอ */
  private remember(bid: string, booking: Booking): void {
    for (const source of [this.staffAll, this.own, this.granted]) {
      const existing = source.get(bid);
      if (existing && !isOlderRevision(booking, existing)) source.set(bid, booking);
    }
    this.publish();
  }

  private publish(): void {
    const staffMode = this.staffSubscription !== null;
    const ready =
      this.loaded.days &&
      this.loaded.own &&
      this.loaded.grants &&
      this.pendingGrants.size === 0 &&
      (!staffMode || this.loaded.staff);

    if (!ready) {
      if (this.failure) this.store.set({ ...LOADING_VIEW, loadState: 'error', loadError: this.failure });
      else if (this.store.get().loadState !== 'loading') this.store.set(LOADING_VIEW);
      return;
    }

    const known = new Map<string, Booking>();
    for (const source of [this.granted, this.own, this.staffAll]) {
      source.forEach((booking, bid) => {
        const existing = known.get(bid);
        if (!existing || !isOlderRevision(booking, existing)) known.set(bid, booking);
      });
    }
    this.bidByCode = new Map([...known].map(([bid, booking]) => [booking.id, bid]));

    const bookings = [...known.values()].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    // พนักงานเห็นรายการจริงครบแล้ว ส่วนลูกค้าเห็นช่วงที่คนอื่นจองเป็นรายการ "ไม่ว่าง" ที่ไม่มีข้อมูลของผู้จอง
    const busy = staffMode ? [] : buildBusyPlaceholders(this.days.values(), bookings, this.grid);
    this.store.set({
      loadState: 'ready',
      loadError: '',
      isStale: this.isStale,
      bookings: [...bookings, ...busy],
      mine: [...known].filter(([bid]) => this.own.has(bid) || this.granted.has(bid)).map(([, booking]) => booking.id),
    });
  }

  /** ฐานข้อมูลปฏิเสธรายการของพนักงาน: แยกกรณีสิทธิ์หมดอายุ (ต้องเข้าสู่ระบบใหม่) ออกจากกรณีข้อมูลไม่ผ่านกติกา */
  private async requireOpenStaffSession(actor: Actor): Promise<void> {
    if (actor.kind !== 'staff' || !this.options.isStaffSessionOpen) return;
    if (await this.options.isStaffSessionOpen(actor.staffId).catch(() => true)) return;
    this.options.onStaffSessionLost?.();
    throw new ApiError('unauthenticated', 'การเข้าสู่ระบบของพนักงานสิ้นสุดแล้ว เข้าสู่ระบบอีกครั้งแล้วทำรายการใหม่');
  }
}
