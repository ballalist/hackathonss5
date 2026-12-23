import { rooms } from '../data/rooms';
import { createSeedBookings } from '../data/seedBookings';
import { staffMembers } from '../data/staff';
import { demoStaffAccounts } from '../data/staffAccounts';
import { businessRules } from '../domain/businessRules';
import { BookingApi } from '../services/bookingApi';
import { BookingRepository } from '../services/bookingRepository';
import { StaffAuth, type StaffSessionRemote } from '../services/staffAuth';
import { getBrowserSessionStorage, getBrowserStorage } from '../services/storage';
import { demoControls } from './demoControls';

/** localStorage ถ้าใช้ได้ ไม่เช่นนั้นข้อมูลอยู่ในหน่วยความจำจนกว่าจะปิดหน้า */
export const browserStorage = getBrowserStorage();

const repository = new BookingRepository(browserStorage, () =>
  createSeedBookings(demoControls.nowMs(), businessRules, rooms),
);

/** ยังไม่รู้ว่าเว็บนี้ต่อฐานข้อมูลหรือไม่จนกว่า dataSource จะเลือกเสร็จ การเข้าสู่ระบบที่มาก่อนจะรอค่านี้ */
let staffRemote: Promise<StaffSessionRemote | null> = new Promise(() => undefined);

/** dataSource บอกผลการเลือกแหล่งข้อมูล: null = เก็บในเบราว์เซอร์, มีค่า = ฐานข้อมูลเป็นผู้ตรวจสิทธิ์พนักงาน */
export function setStaffRemote(remote: Promise<StaffSessionRemote | null>): void {
  staffRemote = remote;
}

/** การเข้าสู่ระบบของฝั่งร้าน จำผู้ที่เข้าสู่ระบบไว้ถึงแค่ปิดแท็บ */
export const staffAuth = new StaffAuth({
  accounts: demoStaffAccounts,
  staff: staffMembers,
  storage: getBrowserSessionStorage(),
  demo: demoControls,
  remote: () => staffRemote,
});

/** ชั้นข้อมูลของโหมดเก็บในเบราว์เซอร์ ใช้เมื่อเว็บไม่ได้ต่อฐานข้อมูล (ดู dataSource.ts) */
export const bookingApi = new BookingApi({
  repository,
  rooms,
  staff: staffMembers,
  rules: businessRules,
  clock: demoControls.nowMs,
  signedInStaffId: staffAuth.currentStaffId,
  demo: demoControls,
});
