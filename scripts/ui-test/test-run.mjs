import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { auditLayout, freezeEndlessMotion, runAxe, waitForMotionSettled } from './browser.mjs';

/** เวลาให้หน้าต่างและการแจ้งเตือนเคลื่อนไหวเสร็จก่อนเก็บภาพ */
const SETTLE_MS = 350;
/** การแจ้งเตือนสำเร็จหายเองในไม่กี่วินาที ภาพหน้าจอรอให้หายก่อน เพราะมันลอยอยู่กับจอและเป็นของการกระทำก่อนหน้า */
const TOAST_GONE_TIMEOUT_MS = 10_000;

/**
 * การทดสอบหนึ่งรอบที่ขนาดจอหนึ่งขนาด
 * เก็บผลของแต่ละรายการตรวจ ผลตรวจโครงหน้า ผลตรวจ axe และรายชื่อภาพหน้าจอ
 */
export class TestRun {
  constructor({ page, viewport, baseUrl, screenshotDir, failureDir, otherPages = [] }) {
    this.page = page;
    /** หน้าของเครื่องอื่นในชุดที่ใช้หลายเครื่อง เก็บภาพไว้ด้วยเมื่อมีข้อที่ไม่ผ่าน */
    this.otherPages = otherPages;
    this.viewport = viewport;
    this.baseUrl = baseUrl;
    this.screenshotDir = screenshotDir;
    this.failureDir = failureDir;
    this.checks = [];
    this.layoutAudits = [];
    this.axeAudits = [];
    this.screenshots = [];
    this.consoleErrors = [];
    /** รูปแบบของ error ที่เบราว์เซอร์ต้องขึ้นเองในข้อที่ตั้งใจให้คำขอล้มเหลว null = ต้องไม่มี error (ดู watchConsole) */
    this.expectedError = null;
    /** ที่อยู่ของแผนที่ Google ที่หน้าเว็บขอโหลด (ชุดทดสอบตอบด้วยหน้าแทน ดู ui-smoke.mjs) */
    this.mapRequests = [];
    /** รหัสการจองที่ลูกค้าได้ในรอบนี้ ใช้ต่อในฝั่งพนักงาน */
    this.bookingCode = '';
  }

  /**
   * เก็บ error ของหน้าไว้รายงาน
   * คำขอที่ล้มเหลว (ฐานข้อมูลปฏิเสธ หรือต่อเน็ตไม่ได้) เบราว์เซอร์ขึ้นเป็น error เองทุกครั้ง แม้หน้าเว็บจัดการแล้ว
   * จึงไม่นับเฉพาะระหว่างข้อที่ตั้งใจให้ล้มเหลว เช่น ใส่รหัสผ่านผิด หรือตัดเน็ต
   */
  watchConsole(page) {
    page.on('pageerror', (error) => this.consoleErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      if (this.expectedError?.test(message.text())) return;
      const { url } = message.location();
      this.consoleErrors.push(url ? `${message.text()} (${url.split('?')[0]})` : message.text());
    });
  }

  /** ทำ body โดยรู้ว่าฐานข้อมูลจะปฏิเสธคำขอในช่วงนั้น */
  whileDenied(body) {
    return this.whileExpecting(/status of 403/, body);
  }

  /**
   * ทำ body โดยรู้ว่าคำขอในช่วงนั้นจะส่งไม่ถึงหรือไม่ได้คำตอบ
   * เมื่อสายหลุด SDK ของ Firestore ลองโหลดภาพเปล่าจาก google.com ด้วย เพื่อจดใน log ของตัวเองว่าเป็นที่เน็ตหรือที่เซิร์ฟเวอร์
   * CSP ของเว็บไม่อนุญาตที่อยู่นี้ เบราว์เซอร์จึงขึ้น error อีกแบบ (ไม่มีผลกับการบันทึกหรือการเชื่อมต่อใหม่)
   */
  whileDisconnected(body) {
    return this.whileExpecting(/net::ERR_|https:\/\/www\.google\.com\/images\/cleardot\.gif/, body);
  }

  async whileExpecting(errorPattern, body) {
    this.expectedError = errorPattern;
    try {
      await body();
    } finally {
      this.expectedError = null;
    }
  }

  /**
   * รันรายการตรวจหนึ่งข้อ ข้อที่ไม่ผ่านถูกบันทึกพร้อมภาพหน้าจอตอนนั้น แล้วทำข้อต่อไป
   * ข้อที่วัดค่าได้คืนข้อความสั้น ๆ (เช่น ค่าต่ำสุดที่วัดได้) รายงานจะแสดงข้อความนั้นคู่กับผล
   */
  async check(name, body) {
    try {
      const measured = await body();
      const note = typeof measured === 'string' ? measured : '';
      this.checks.push({ name, ok: true, detail: '', note });
      console.log(`  ✓ ${name}${note ? `\n      ${note}` : ''}`);
    } catch (error) {
      const detail = String(error instanceof Error ? error.message : error).split('\n')[0];
      this.checks.push({ name, ok: false, detail });
      console.log(`  ✗ ${name}\n      ${detail}`);
      await this.captureFailure();
    }
  }

  /** ตรวจโครงหน้าและการเข้าถึงของสิ่งที่อยู่บนจอตอนนี้ (axe: false = ตรวจเฉพาะโครงหน้า) */
  async inspect(label, { axe = true } = {}) {
    // ชิ้นที่กำลังลอยขึ้นมายังโปร่งแสงและยังไม่เข้าที่ ผลตรวจสีและขนาดจะคลาด จึงรอให้เล่นจบก่อน
    await waitForMotionSettled(this.page);
    this.layoutAudits.push({ label, ...(await auditLayout(this.page)) });
    if (axe) this.axeAudits.push({ label, violations: await runAxe(this.page) });
  }

  /** เก็บภาพหน้าจอเป็นหลักฐาน keepToast ใช้กับภาพที่ตั้งใจให้เห็นการแจ้งเตือนสำเร็จ */
  async capture(name, { fullPage = false, keepToast = false, page = this.page } = {}) {
    if (!keepToast) {
      await page
        .waitForFunction(() => !document.querySelector('.toast'), { timeout: TOAST_GONE_TIMEOUT_MS })
        .catch(() => {});
    }
    await page.evaluate(() => document.fonts.ready);
    // ภาพเต็มหน้าเก็บจากต้นหน้า มิฉะนั้นแถบเมนูที่ตรึงไว้จะถูกวาดคาอยู่กลางภาพตรงตำแหน่งที่เลื่อนค้างไว้
    const scrollY = fullPage ? await page.evaluate(() => window.scrollY) : 0;
    if (scrollY > 0) await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    // เมาส์ค้างอยู่ตรงจุดที่กดครั้งล่าสุด ชิ้นที่บังเอิญเลื่อนมาอยู่ใต้เมาส์จะแสดงสภาพตอนชี้ (เช่น การ์ดห้องยกตัวขึ้น)
    // จึงย้ายเมาส์ไปมุมจอก่อน ภาพทุกภาพจึงเป็นสภาพปกติของหน้า
    await page.mouse.move(0, 0);
    // ภาพเคลื่อนไหวที่มีจุดจบต้องเล่นจบ และภาพเคลื่อนไหวที่เล่นวน (หน้าแรก) หยุดไว้ที่จุดเริ่มต้น ภาพจึงเหมือนเดิมทุกครั้งที่รัน
    await waitForMotionSettled(page);
    const resumeMotion = await freezeEndlessMotion(page);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    const file = `${this.viewport.name}-${name}.png`;
    // ภาพเต็มหน้าบนจอที่เมนูหลักเป็นแถบล่างตรึงกับจอ (มือถือ): ขยายจอให้สูงเท่าหน้าก่อนเก็บภาพ แถบจึงอยู่ท้ายภาพ
    // เหมือนตอนผู้ใช้เลื่อนถึงท้ายหน้า (ค่าเริ่มต้นเก็บภาพเลยขอบจอโดยไม่ขยายจอ แถบที่ตรึงไว้จะถูกวาดคากลางภาพ)
    // จอกว้างไม่มีแถบล่างจึงใช้ค่าเริ่มต้น ซึ่งไม่รวมช่องของแถบเลื่อนไว้ในภาพ
    const hasFixedBottomBar =
      fullPage &&
      (await page.evaluate(() => {
        const nav = document.querySelector('.app-nav');
        return nav !== null && getComputedStyle(nav).position === 'fixed';
      }));
    try {
      await page.screenshot({
        path: path.join(this.screenshotDir, file),
        fullPage,
        captureBeyondViewport: !hasFixedBottomBar,
      });
    } finally {
      await resumeMotion();
    }
    if (scrollY > 0) await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), scrollY);
    this.screenshots.push({ file, name });
  }

  /** ภาพตอนที่รายการตรวจไม่ผ่าน เก็บนอก docs/ เพื่อใช้ไล่หาสาเหตุ */
  async captureFailure() {
    mkdirSync(this.failureDir, { recursive: true });
    const name = `${this.viewport.name}-check-${this.checks.length}`;
    for (const [index, page] of [this.page, ...this.otherPages].entries()) {
      const file = index === 0 ? `${name}.png` : `${name}-page-${index + 1}.png`;
      await page.screenshot({ path: path.join(this.failureDir, file) }).catch(() => {});
    }
  }

  get failedChecks() {
    return this.checks.filter((item) => !item.ok);
  }
}
