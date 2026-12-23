import type { DocumentReference, Transaction } from 'firebase/firestore';
import type { Booking } from '../../domain/types';
import { fromBookingDoc } from './bookingDoc';
import { isPermissionDenied } from './errors';

/**
 * การบันทึกหนึ่งรายการของผู้ใช้ ซึ่งอาจส่งไปฐานข้อมูลมากกว่าหนึ่งรอบ
 *
 * คำตอบของฐานข้อมูลหายระหว่างทางได้ทั้งที่บันทึกแล้ว (เช่น เน็ตมือถือหลุดพอดี) SDK จะส่งซ้ำให้เอง และผู้ใช้อาจกดส่งซ้ำ
 * รอบใหม่จึงต้องรู้ว่าสิ่งที่พบในฐานข้อมูลเป็นของตัวเอง ไม่เช่นนั้นลูกค้าจะถูกบอกว่ามีคนจองตัดหน้า ทั้งที่เป็นการจองของตัวเอง
 */
export interface Saving {
  /** สิ่งที่ผู้ใช้ขอ กดส่งคำขอเดิมซ้ำจะได้ Saving เดิมจนกว่าจะรู้ผล */
  readonly request: string;
  /** ชื่อเอกสารของรายการจอง ส่งกี่รอบก็ชื่อเดิม ฐานข้อมูลจึงมีได้รายการเดียว */
  readonly bid: string;
  /** ทุกฉบับที่ส่งไปแล้ว ว่าง = ยังไม่เคยส่ง จึงรู้แน่ว่ายังไม่ได้บันทึก */
  readonly sent: Booking[];
}

/** ใช้ throw เพื่อออกจาก transaction โดยไม่เขียนอะไร เมื่อพบว่ารอบก่อนบันทึกไปแล้ว */
export class AlreadySaved<T> {
  constructor(readonly outcome: T) {}
}

/** การจองใหม่ที่เคยส่งแต่ไม่ได้คำตอบ: ฐานข้อมูลบันทึกไว้แล้วหรือยัง */
export async function findSavedBooking(
  transaction: Transaction,
  ref: DocumentReference,
  saving: Saving,
): Promise<Booking | null> {
  if (saving.sent.length === 0) return null;
  try {
    return fromBookingDoc((await transaction.get(ref)).data());
  } catch (error) {
    // กติกาไม่ให้ลูกค้าอ่านรายการที่ไม่มีอยู่ การถูกปฏิเสธจึงแปลว่ายังไม่ได้บันทึก
    if (isPermissionDenied(error)) return null;
    throw error;
  }
}
