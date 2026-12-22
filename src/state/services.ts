import { rooms } from '../data/rooms';
import { createSeedBookings } from '../data/seedBookings';
import { staffMembers } from '../data/staff';
import { demoStaffAccounts } from '../data/staffAccounts';
import { businessRules } from '../domain/businessRules';
import { BookingApi } from '../services/bookingApi';
import { BookingRepository } from '../services/bookingRepository';
import { StaffAuth } from '../services/staffAuth';
import { getBrowserSessionStorage, getBrowserStorage } from '../services/storage';
import { demoControls } from './demoControls';

/** localStorage ถ้าใช้ได้ ไม่เช่นนั้นข้อมูลอยู่ในหน่วยความจำจนกว่าจะปิดหน้า */
export const browserStorage = getBrowserStorage();

const repository = new BookingRepository(browserStorage, () =>
  createSeedBookings(demoControls.nowMs(), businessRules, rooms),
);

/** การเข้าสู่ระบบจำลองของฝั่งร้าน จำผู้ที่เข้าสู่ระบบไว้ถึงแค่ปิดแท็บ */
export const staffAuth = new StaffAuth({
  accounts: demoStaffAccounts,
  staff: staffMembers,
  storage: getBrowserSessionStorage(),
  demo: demoControls,
});

/** API จำลองตัวเดียวที่ทั้งหน้าลูกค้าและหน้าพนักงานใช้ร่วมกัน */
export const bookingApi = new BookingApi({
  repository,
  rooms,
  staff: staffMembers,
  rules: businessRules,
  clock: demoControls.nowMs,
  signedInStaffId: staffAuth.currentStaffId,
  demo: demoControls,
});
