import { type Firestore, type Transaction, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { Booking } from '../../domain/types';
import { toBookingDoc } from './bookingDoc';
import { isPermissionDenied } from './errors';
import { type SpaceRefs, expiryFields, spaceRefs } from './refs';
import { type CellGrid, type RoomDay, cellsFor, isAnyTaken, parseRoomDay, roomDayId } from './roomDay';

/**
 * ข้อมูลตัวอย่างของพื้นที่ทดลอง เขียนตรงโดยไม่ผ่านขั้นการจองปกติ (รายการเมื่อวาน รายการที่เช็กอินแล้ว ฯลฯ)
 * firestore.rules ยอมให้เขียนแบบนี้เฉพาะพื้นที่ทดลอง ข้อมูลจริงของร้านไม่มีทางนี้
 */
interface SandboxContext {
  db: Firestore;
  space: string;
  grid: CellGrid;
  nowMs: number;
}

/** ค่าที่บอกว่าตารางห้องว่างฉบับนี้มาจากข้อมูลตัวอย่าง ไม่ใช่การจองหรือการคืนห้อง */
const SEEDED = { lastOp: 'seed', lastBid: '' };

function writeSampleBooking(
  transaction: Transaction,
  refs: SpaceRefs,
  bid: string,
  booking: Booking,
  { space, nowMs }: SandboxContext,
): void {
  const data = toBookingDoc(booking, { space, ownerUid: '' });
  const expiry = expiryFields(space, nowMs);
  transaction.set(refs.booking(bid), { ...data, seed: true, sAt: serverTimestamp(), ...expiry });
  transaction.set(refs.lookup(data.lookupId), { bid, seed: true, ...expiry });
}

/** พื้นที่ทดลองที่ยังไม่เคยใช้: ใส่ข้อมูลตัวอย่างให้ครบในครั้งเดียว (สองแท็บเปิดพร้อมกันก็ได้ชุดเดียว) */
export async function seedSandbox(context: SandboxContext, createSeed: () => Booking[]): Promise<void> {
  const { db, space, grid, nowMs } = context;
  const refs = spaceRefs(db, space);
  const isSeeded = async () => (await getDoc(refs.marker)).exists();
  if (await isSeeded()) return;

  const seed = runTransaction(db, async (transaction) => {
    if ((await transaction.get(refs.marker)).exists()) return;
    const expiry = expiryFields(space, nowMs);
    transaction.set(refs.marker, { sAt: serverTimestamp(), ...expiry });

    const days = new Map<string, RoomDay>();
    for (const booking of createSeed()) {
      writeSampleBooking(transaction, refs, `seed-${booking.id}`, booking, context);
      if (!booking.blocksAvailability) continue;
      const id = roomDayId(booking.roomId, booking.date);
      const day = days.get(id) ?? { roomId: booking.roomId, date: booking.date, taken: [] };
      days.set(id, { ...day, taken: [...day.taken, ...cellsFor(booking, grid)] });
    }
    days.forEach((day) => {
      transaction.set(refs.roomDay(day.roomId, day.date), { ...day, ...SEEDED, sAt: serverTimestamp(), ...expiry });
    });
  });

  try {
    await seed;
  } catch (error) {
    // อีกแท็บใส่เสร็จก่อนพอดี: กติกาไม่ให้เขียนทับ คำขอนี้จึงถูกปฏิเสธ ทั้งที่ข้อมูลพร้อมใช้แล้ว
    if (!isPermissionDenied(error) || !(await isSeeded())) throw error;
  }
}

/** จำลองลูกค้าอีกรายที่ได้ห้องเดียวกันไปก่อนเสี้ยววินาที เพื่อทดสอบการกันจองซ้อนตอนบันทึก */
export async function insertCompetitor(context: SandboxContext, competitor: Booking): Promise<void> {
  const { db, space, grid, nowMs } = context;
  const refs = spaceRefs(db, space);
  const cells = cellsFor(competitor, grid);
  const dayRef = refs.roomDay(competitor.roomId, competitor.date);

  await runTransaction(db, async (transaction) => {
    const day = parseRoomDay((await transaction.get(dayRef)).data()) ?? {
      roomId: competitor.roomId,
      date: competitor.date,
      taken: [],
    };
    if (isAnyTaken(day, cells)) return;
    writeSampleBooking(transaction, refs, refs.newBooking().id, competitor, context);
    transaction.set(dayRef, {
      ...day,
      taken: [...day.taken, ...cells],
      ...SEEDED,
      sAt: serverTimestamp(),
      ...expiryFields(space, nowMs),
    });
  });
}
