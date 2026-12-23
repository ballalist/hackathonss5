/**
 * เส้นทางที่พิสูจน์ว่าทุกอุปกรณ์ใช้ฐานข้อมูลเดียวกัน:
 * เปิดเว็บจากเบราว์เซอร์สามตัวที่ไม่มีอะไรร่วมกัน (คนละ browser context จึงไม่เห็น localStorage หรือ cookie ของกัน)
 *
 *   ผู้จอง       จองห้อง แล้วเปิดหน้าการจองของฉันค้างไว้
 *   ลูกค้าอีกราย  เปิดหน้าจองวันและเวลาเดียวกันค้างไว้
 *   พนักงาน     เข้าสู่ระบบแล้วจัดการคำขอที่มาจากอีกเครื่อง
 *
 * ไม่มีการโหลดหน้าใหม่ระหว่างรอผล (ยกเว้นข้อที่ตรวจเรื่องนั้นโดยตรง) สิ่งที่เปลี่ยนบนจอจึงมาจากฐานข้อมูลเท่านั้น
 */
import {
  assert,
  click,
  clickButton,
  loseNextSaveReply,
  replaceText,
  setDate,
  waitForNoText,
  waitForSelector,
  waitForText,
  waitUntil,
} from './browser.mjs';
import {
  ACCOUNTS,
  DIALOG_SUBMIT,
  SUBMIT_REQUEST,
  availabilityOf,
  goTo,
  openFresh,
  roomCard,
  searchRooms,
  signIn,
  statusCard,
  waitForBookingRow,
} from './steps.mjs';

const ROOM = { id: 'tab', name: 'Tab' };
const START_MINUTE = 10 * 60;
const BOOKER = { name: 'คุณข้ามเครื่อง ทดสอบ', phone: '0844445555' };
const UNLUCKY_BOOKER = { name: 'คุณเน็ตหลุด ทดสอบ', phone: '0855556666' };
const WRONG_PHONE = '0899999999';

/** รายการจองทั้งชุดของโหมดเก็บในเบราว์เซอร์ (src/services/bookingRepository.ts) ต้องไม่มีเมื่อใช้ฐานข้อมูล */
const LOCAL_BOOKINGS_KEY = 'spacebar.bookings.v1';
/** พื้นที่ทดลองของเบราว์เซอร์ (src/services/firestore/config.ts) */
const SANDBOX_KEY = 'spacebar.sandbox.v1';

/** วันที่จะจอง: วันเปิดร้านวันที่สองนับจากพรุ่งนี้ อ่านจากปุ่มเลือกวันบนหน้าจอ ชุดทดสอบจึงไม่ต้องรู้วันหยุดเอง */
function pickOpenDate(page) {
  return page.$$eval('input[name="search-date-chip"]', (chips) => {
    const open = chips.slice(1).filter((chip) => !chip.disabled);
    return open[1].value;
  });
}

/** กรอกข้อมูลผู้จองของห้องที่เลือกแล้วส่งคำขอ คืนรหัสการจองที่หน้าผลลัพธ์แสดง */
async function submitRequest(page, customer) {
  await clickButton(page, `เลือกห้อง ${ROOM.name}`);
  await replaceText(page, '#booking-name', customer.name);
  await replaceText(page, '#booking-phone', customer.phone);
  await click(page, '#booking-terms');
  await click(page, SUBMIT_REQUEST);
  return (await waitForSelector(page, '.status-card__code')).evaluate((code) => code.innerText.trim());
}

function waitForAvailability(page, expected) {
  return waitUntil(
    page,
    `ห้อง ${ROOM.name} ขึ้น "${expected}" เองโดยไม่โหลดหน้าใหม่`,
    (selector, text) => document.querySelector(`${selector} .availability`)?.innerText.trim() === text,
    roomCard(ROOM.id),
    expected,
  );
}

/** จำนวนรายการของผู้จองคนนี้ในตารางของพนักงาน รวมรายการที่ยกเลิกแล้ว */
function countBookingRows(page, name) {
  return page.$$eval(
    '.booking-table__row',
    (rows, text) => rows.filter((row) => row.innerText.includes(text)).length,
    name,
  );
}

/**
 * @param run        ผลของชุดนี้ (page = เครื่องของผู้จอง)
 * @param devices    หน้าของแต่ละเครื่อง: booker, other, staff
 * @param siteUrl    ที่อยู่เว็บ ใส่เวลาจำลองเมื่อทดสอบในพื้นที่ทดลอง
 * @param sandbox    true = ใช้พื้นที่ทดลองเดียวกันทั้งสามเครื่อง (เว็บจริง) false = ใช้ข้อมูลหลักของร้าน (ตัวจำลอง)
 */
export async function runSharedDataScenario(run, { devices, siteUrl, sandbox }) {
  const { booker, other, staff } = devices;
  const bookPage = `${siteUrl}#book`;
  const search = { startMinute: START_MINUTE, durationMinutes: 60, attendees: 2 };
  let date = '';

  await run.check('หน้าเว็บบอกว่าใช้ฐานข้อมูล และไม่มีรายการจองค้างในเบราว์เซอร์ แม้เคยเปิดเว็บรุ่นที่เก็บในเบราว์เซอร์', async () => {
    const { identifier } = await booker.evaluateOnNewDocument((key) => {
      if (window.location.protocol.startsWith('http')) localStorage.setItem(key, '[]');
    }, LOCAL_BOOKINGS_KEY);
    await openFresh(booker, bookPage);
    await booker.removeScriptToEvaluateOnNewDocument(identifier);
    await waitForText(booker, 'ว่าง ', '#results-heading');
    await waitForText(booker, sandbox ? 'โหมดทดลอง: ข้อมูลตัวอย่างชุดนี้' : 'ฐานข้อมูลเดียวกันทุกอุปกรณ์', '.app-footer');
    const stored = await booker.evaluate((key) => localStorage.getItem(key), LOCAL_BOOKINGS_KEY);
    assert(stored === null, 'ยังมีรายการจองเก็บใน localStorage');
    if (sandbox) await shareSandbox(booker, [other, staff]);
    date = await pickOpenDate(booker);
  });

  await run.check('ก่อนจอง: ลูกค้าสองรายจากคนละเครื่องเห็นห้องว่างตรงกัน', async () => {
    await openFresh(other, bookPage);
    await waitForText(other, 'ว่าง ', '#results-heading');
    for (const page of [booker, other]) {
      await searchRooms(page, { ...search, date });
      await waitForAvailability(page, 'ว่าง');
    }
  });

  await run.check('จองจากเครื่องหนึ่ง: อีกเครื่องเห็นห้องไม่ว่างเองทันที โดยไม่เห็นชื่อ เบอร์โทร หรือรหัสของผู้จอง', async () => {
    run.bookingCode = await submitRequest(booker, BOOKER);

    await waitForAvailability(other, 'ไม่ว่าง');
    const visible = await other.evaluate(() => document.documentElement.textContent);
    for (const secret of [BOOKER.name, BOOKER.phone, run.bookingCode]) {
      assert(!visible.includes(secret), `เครื่องอื่นเห็นข้อมูลของผู้จอง: ${secret}`);
    }
    // ห้องที่ไม่ว่างย้ายไปอยู่ท้ายรายการ เลื่อนไปหาก่อนเก็บภาพ
    await other.$eval(roomCard(ROOM.id), (card) => card.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await run.capture('shared-other-customer', { page: other });
  });

  await run.check('พนักงานอีกเครื่องเห็นคำขอนั้นพร้อมชื่อผู้จอง แล้วยืนยันและบันทึกมัดจำ', async () => {
    await openFresh(staff, `${siteUrl}#staff`);
    await waitForSelector(staff, '#staff-username');
    await signIn(staff, ACCOUNTS.owner);
    await waitForSelector(staff, '#day-nav-date');
    await setDate(staff, '#day-nav-date', date);
    await waitForBookingRow(staff, run.bookingCode, BOOKER.name);
    await clickButton(staff, `ยืนยัน ${run.bookingCode}`, '.booking-table');
    await click(staff, '#action-deposit');
    await click(staff, DIALOG_SUBMIT);
    await waitForBookingRow(staff, run.bookingCode, 'ยืนยันแล้ว');
    await run.capture('shared-staff', { page: staff });
  });

  await run.check('เครื่องของผู้จองเห็นสถานะเปลี่ยนเป็นยืนยันแล้วเอง โดยไม่ต้องโหลดหน้าใหม่', async () => {
    await waitForText(booker, 'ยืนยันแล้ว', `${statusCard(run.bookingCode)} .badge`);
    await waitForText(booker, 'ร้านได้รับแล้ว', statusCard(run.bookingCode));
    await run.capture('shared-booker', { page: booker });
  });

  await run.check('ปิดแล้วเปิดเว็บใหม่จากเครื่องเดิม: การจองยังอยู่', async () => {
    await openFresh(booker, `${siteUrl}#my-bookings`);
    await waitForText(booker, 'ยืนยันแล้ว', `${statusCard(run.bookingCode)} .badge`);
  });

  await run.check('อีกเครื่องค้นหาการจองนี้ได้เมื่อรู้ทั้งรหัสและเบอร์โทร เบอร์ผิดไม่พบ', async () => {
    await goTo(other, 'my-bookings');
    const lookUp = async (phone) => {
      await replaceText(other, '#lookup-code', run.bookingCode);
      await replaceText(other, '#lookup-phone', phone);
      await click(other, '.lookup-form button[type="submit"]');
    };
    await lookUp(WRONG_PHONE);
    await waitForText(other, 'ไม่พบการจองนี้', '.lookup-form');
    await lookUp(BOOKER.phone);
    await waitForText(other, 'ยืนยันแล้ว', `${statusCard(run.bookingCode)} .badge`);
  });

  await run.check('ยกเลิกจากเครื่องหนึ่ง: ผู้จองและพนักงานเห็นว่ายกเลิกแล้ว และห้องกลับมาว่าง', async () => {
    await clickButton(other, 'ยกเลิกการจองนี้', statusCard(run.bookingCode));
    await click(other, DIALOG_SUBMIT);
    await waitForText(other, 'ยกเลิกแล้ว', `${statusCard(run.bookingCode)} .badge`);
    await waitForText(booker, 'ยกเลิกแล้ว', `${statusCard(run.bookingCode)} .badge`);
    await waitForBookingRow(staff, run.bookingCode, 'ยกเลิกแล้ว');
    await goTo(other, 'book');
    await searchRooms(other, { ...search, date });
    await waitForAvailability(other, 'ว่าง');
    assert((await availabilityOf(other, ROOM.id)) === 'ว่าง', 'ห้องที่ยกเลิกแล้วยังไม่ว่าง');
  });

  let unluckyCode = '';
  await run.check('เน็ตขาดหลังบันทึกแต่ก่อนได้คำตอบ: ผู้จองได้รหัสตามปกติ ไม่ถูกบอกว่ามีคนจองตัดหน้า และร้านเห็นรายการเดียว', () =>
    run.whileDisconnected(async () => {
      await goTo(booker, 'book');
      await searchRooms(booker, { ...search, date });
      await waitForAvailability(booker, 'ว่าง');
      // ตัวจำลองที่เปิดค้างไว้อาจมีรายการของการทดสอบครั้งก่อน จึงนับเฉพาะที่เพิ่มขึ้น
      const earlier = await countBookingRows(staff, UNLUCKY_BOOKER.name);
      const expectLostReply = await loseNextSaveReply(booker);
      unluckyCode = await submitRequest(booker, UNLUCKY_BOOKER);
      await expectLostReply();
      await waitForBookingRow(staff, unluckyCode, UNLUCKY_BOOKER.name);
      const added = (await countBookingRows(staff, UNLUCKY_BOOKER.name)) - earlier;
      assert(added === 1, `ร้านเห็นคำขอเดียวกัน ${added} รายการ`);
    }),
  );

  await run.check('เครื่องที่เน็ตหลุดบอกว่าข้อมูลอาจไม่ล่าสุด แล้วได้การเปลี่ยนแปลงระหว่างนั้นเองเมื่อเน็ตกลับมา', () =>
    run.whileDisconnected(async () => {
      const notice = 'ขาดการเชื่อมต่อกับระบบจอง';
      await waitForAvailability(other, 'ไม่ว่าง');
      await other.setOfflineMode(true);
      try {
        await waitForText(other, notice, '.app');
        await clickButton(booker, 'ยกเลิกการจองนี้', statusCard(unluckyCode));
        await click(booker, DIALOG_SUBMIT);
        await waitForBookingRow(staff, unluckyCode, 'ยกเลิกแล้ว');
        assert((await availabilityOf(other, ROOM.id)) === 'ไม่ว่าง', 'เครื่องที่ออฟไลน์ไม่ควรรู้การเปลี่ยนแปลง');
        await other.evaluate(() => window.scrollTo(0, 0));
        await run.capture('shared-offline', { page: other });
      } finally {
        await other.setOfflineMode(false);
      }
      await waitForAvailability(other, 'ว่าง');
      await waitForNoText(other, notice, '.app');
    }),
  );

  await run.check('ออกจากระบบแล้วเครื่องของพนักงานไม่เหลือข้อมูลของลูกค้าบนจอ', async () => {
    await clickButton(staff, 'ออกจากระบบ', '.staff-head');
    await waitForSelector(staff, '#staff-username');
    const visible = await staff.evaluate(() => document.documentElement.textContent);
    assert(!visible.includes(BOOKER.name) && !visible.includes(BOOKER.phone), 'ยังเห็นข้อมูลของลูกค้าหลังออกจากระบบ');
  });

  run.checks.push({
    name: 'ตลอดการทดสอบ: ไม่มี error ใน console ของทั้งสามเครื่อง',
    ok: run.consoleErrors.length === 0,
    detail: run.consoleErrors.join(' ; '),
  });
}

/** ให้เครื่องอื่นใช้พื้นที่ทดลองเดียวกับเครื่องแรก ปกติแต่ละเบราว์เซอร์ได้พื้นที่ของตัวเอง */
async function shareSandbox(from, others) {
  const sandbox = await from.evaluate((key) => localStorage.getItem(key), SANDBOX_KEY);
  assert(sandbox !== null, 'ไม่พบพื้นที่ทดลองของเครื่องแรก');
  for (const page of others) {
    await page.evaluateOnNewDocument(
      (key, value) => {
        if (window.location.protocol.startsWith('http')) localStorage.setItem(key, value);
      },
      SANDBOX_KEY,
      sandbox,
    );
  }
}
