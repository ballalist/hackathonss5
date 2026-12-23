/** ค่าและขั้นตอนพื้นฐานที่เส้นทางทดสอบทุกชุดใช้ร่วมกัน: เปิดหน้า ค้นหาห้อง เข้าสู่ระบบ และอ่านสถานะบนจอ */
import { chooseChip, click, replaceText, setDate, waitForText, waitUntil } from './browser.mjs';

/**
 * เวลาร้านจำลอง: วันเสาร์ 19 ธ.ค. 2569 เวลา 14:50 น. (ส่งให้แอปทาง ?demoNow=)
 * ร้านเปิดอยู่ วันจันทร์ถัดไปเป็นวันปิด และข้อมูลตัวอย่างมีรายการครบทุกสถานะที่ต้องทดสอบ
 */
export const SCENARIO = {
  demoNow: '2026-12-19T14:50',
  nowMinute: 14 * 60 + 50,
  today: '2026-12-19',
  tomorrow: '2026-12-20',
  closedDay: '2026-12-21',
  pastDay: '2026-12-10',
  beyondHorizon: '2027-02-01',
};

/**
 * บัญชีสาธิตของหน้าพนักงานที่ชุดทดสอบใช้ ค่าเดียวกับ src/data/staffAccounts.ts และตารางใน README
 * (ชุดทดสอบเป็น JavaScript ที่รันนอก Vite จึงนำเข้าไฟล์ TypeScript นั้นตรง ๆ ไม่ได้ ถ้าค่าไม่ตรงกัน ขั้นเข้าสู่ระบบจะไม่ผ่าน)
 * เวลาร้านจำลอง 14:50 น. อยู่ในกะบ่าย
 */
export const ACCOUNTS = {
  afternoon: { username: 'afternoon', password: 'demo-afternoon', name: 'พนักงานกะบ่าย' },
  owner: { username: 'owner', password: 'demo-owner', name: 'พี่แนน (เจ้าของร้าน)' },
};

export const SUBMIT_REQUEST = '.details-form button[type="submit"]';

export const DIALOG = 'dialog[open]';

export const DIALOG_SUBMIT = 'dialog[open] button[type="submit"]';

export const LOGIN_SUBMIT = '.staff-login button[type="submit"]';

/** สิ่งที่เห็นได้เฉพาะเมื่อเข้าสู่ระบบแล้ว */
export const STAFF_ONLY = ['.staff-head', '#queue-title', '#rooms-now-title', '.schedule', '.booking-table', '.app-nav__count'];

export const roomCard = (roomId) => `article[aria-labelledby="room-${roomId}-name"]`;

export const statusCard = (code) => `article[aria-labelledby="booking-${code}-heading"]`;

export function goTo(page, route) {
  return click(page, `a.app-nav__link[href="#${route}"]`);
}

/**
 * เปิดที่อยู่นั้นด้วยการโหลดหน้าใหม่ทั้งหน้า
 * ไปหน้าเปล่าก่อน เพราะที่อยู่ที่ต่างจากหน้าปัจจุบันแค่ส่วนหลัง # ไม่ทำให้เบราว์เซอร์โหลดหน้าใหม่
 */
export async function openFresh(page, url) {
  await page.goto('about:blank');
  return page.goto(url, { waitUntil: 'domcontentloaded' });
}

export async function searchRooms(page, { date, startMinute, durationMinutes, attendees }) {
  await setDate(page, '#search-date', date);
  await page.select('#search-start', String(startMinute));
  await chooseChip(page, 'search-duration', durationMinutes);
  await replaceText(page, '#search-attendees', String(attendees));
}

/**
 * ข้อความแจ้งของฟอร์มขึ้น ได้โฟกัส และอยู่ในจอ
 * บนมือถือข้อความอยู่เหนือปุ่มส่งเกินหนึ่งจอ ถ้าโฟกัสไม่ย้ายไป ผู้ใช้จะเห็นแค่ปุ่มที่กดแล้วไม่มีอะไรเกิดขึ้น
 */
export function waitForFormFeedback(page, text) {
  return waitUntil(
    page,
    `โฟกัสและหน้าจออยู่ที่ข้อความ "${text}"`,
    (expected) => {
      const box = document.activeElement;
      if (!box?.matches('.feedback-slot') || !box.innerText.includes(expected)) return false;
      const { top } = box.getBoundingClientRect();
      return top >= 0 && top < window.innerHeight;
    },
    text,
  );
}

export function availabilityOf(page, roomId) {
  return page.$eval(`${roomCard(roomId)} .availability`, (element) => element.innerText.trim());
}

/** เข้าสู่ระบบจากฟอร์มของหน้าพนักงาน แล้วรอจนหน้าพนักงานแสดงชื่อผู้ทำรายการของบัญชีนั้น */
export async function signIn(page, account) {
  await replaceText(page, '#staff-username', account.username);
  await replaceText(page, '#staff-password', account.password);
  await click(page, LOGIN_SUBMIT);
  await waitForText(page, account.name, '.staff-account');
}

/** ส่วนของหน้าพนักงานที่ยังอยู่บนจอ (ต้องว่างเมื่อยังไม่เข้าสู่ระบบ) */
export function visibleStaffContent(page) {
  return page.evaluate(
    (selectors) => selectors.filter((selector) => document.querySelector(selector) !== null),
    STAFF_ONLY,
  );
}

export function waitForBookingRow(page, identifier, expectedText) {
  return waitUntil(
    page,
    `แถวของ ${identifier} แสดง "${expectedText}"`,
    (id, expected) =>
      [...document.querySelectorAll('.booking-table__row')].some(
        (row) => row.innerText.includes(id) && row.innerText.includes(expected),
      ),
    identifier,
    expectedText,
  );
}
