import { rooms } from '../data/rooms';
import { createSeedBookings } from '../data/seedBookings';
import { staffMembers } from '../data/staff';
import { businessRules } from '../domain/businessRules';
import { BookingApi } from '../services/bookingApi';
import { BookingRepository } from '../services/bookingRepository';
import { getBrowserStorage } from '../services/storage';
import { demoControls } from './demoControls';

/** localStorage ถ้าใช้ได้ ไม่เช่นนั้นข้อมูลอยู่ในหน่วยความจำจนกว่าจะปิดหน้า */
export const browserStorage = getBrowserStorage();

const repository = new BookingRepository(browserStorage, () =>
  createSeedBookings(demoControls.nowMs(), businessRules, rooms),
);

/** API จำลองตัวเดียวที่ทั้งหน้าลูกค้าและหน้าพนักงานใช้ร่วมกัน */
export const bookingApi = new BookingApi({
  repository,
  rooms,
  staff: staffMembers,
  rules: businessRules,
  clock: demoControls.nowMs,
  demo: demoControls,
});
