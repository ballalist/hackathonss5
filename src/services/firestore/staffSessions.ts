import { type Firestore, Timestamp, doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { ApiError } from '../apiError';
import type { StaffSessionRemote } from '../staffAuth';
import { isPermissionDenied, toNetworkError } from './errors';

/** อายุของสิทธิ์พนักงานหลังเข้าสู่ระบบ: ครอบคลุมหนึ่งวันทำงาน (firestore.rules รับไม่เกิน 13 ชั่วโมง เผื่อนาฬิกาเครื่องคลาด) */
export const STAFF_SESSION_HOURS = 12;

/**
 * สิทธิ์ของพนักงานในฐานข้อมูล: เอกสาร staffSessions/{uid} ของเบราว์เซอร์ที่เข้าสู่ระบบ
 *
 * หน้าเว็บส่งตัวพิสูจน์รหัสผ่าน (ค่าที่คำนวณจากชื่อผู้ใช้กับรหัสผ่าน) กติกาของฐานข้อมูลเทียบกับค่าที่เก็บในกติกา
 * แล้วจึงยอมให้สร้างเอกสารนี้ การอ่านรายการจองของลูกค้าและการทำรายการฝั่งร้านทุกครั้งตรวจเอกสารนี้ที่ฐานข้อมูล
 * การข้ามหน้าเข้าสู่ระบบด้วยการแก้ข้อมูลในเบราว์เซอร์จึงไม่ทำให้อ่านหรือแก้รายการจองได้
 */
export class FirestoreStaffSessions implements StaffSessionRemote {
  /** การปิดสิทธิ์ที่ยังส่งไม่ถึงฐานข้อมูล เปิดสิทธิ์ใหม่ต้องรอ มิฉะนั้นคำสั่งลบที่มาถึงทีหลังจะลบสิทธิ์ของบัญชีใหม่ */
  private closing: Promise<void> = Promise.resolve();

  constructor(
    private readonly db: Firestore,
    private readonly uid: string,
    private readonly nowMs: () => number = Date.now,
  ) {}

  private get ref() {
    return doc(this.db, 'staffSessions', this.uid);
  }

  async open(staffId: string, key: string): Promise<void> {
    await this.closing;
    const expireAt = Timestamp.fromMillis(this.nowMs() + STAFF_SESSION_HOURS * 3_600_000);
    try {
      // ใช้ transaction เพราะต้องรู้ผลจากฐานข้อมูลก่อนถือว่าเข้าสู่ระบบแล้ว (การเขียนธรรมดาจะรอเงียบ ๆ เมื่อออฟไลน์)
      await runTransaction(this.db, async (transaction) => {
        transaction.set(this.ref, { staffId, key, sAt: serverTimestamp(), expireAt });
      });
    } catch (error) {
      if (isPermissionDenied(error)) throw new ApiError('unauthenticated', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      throw toNetworkError(error);
    }
  }

  /** สิทธิ์ของผู้นี้ยังใช้ได้อยู่หรือไม่ ตรวจไม่ได้เพราะเครือข่าย = โยน error ให้ผู้เรียกตัดสินใจ */
  async isOpen(staffId: string): Promise<boolean> {
    const data = (await getDoc(this.ref)).data();
    return data?.staffId === staffId && data.expireAt instanceof Timestamp && data.expireAt.toMillis() > this.nowMs();
  }

  close(): Promise<void> {
    this.closing = runTransaction(this.db, async (transaction) => {
      transaction.delete(this.ref);
    }).catch(() => {
      // ปิดไม่สำเร็จ (เช่น ออฟไลน์): สิทธิ์นี้ใช้ได้เฉพาะจากเบราว์เซอร์นี้และหมดอายุเองตามเวลา
    });
    return this.closing;
  }
}
