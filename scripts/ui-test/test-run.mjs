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
  constructor({ page, viewport, baseUrl, screenshotDir, failureDir }) {
    this.page = page;
    this.viewport = viewport;
    this.baseUrl = baseUrl;
    this.screenshotDir = screenshotDir;
    this.failureDir = failureDir;
    this.checks = [];
    this.layoutAudits = [];
    this.axeAudits = [];
    this.screenshots = [];
    this.consoleErrors = [];
    /** ที่อยู่ของแผนที่ Google ที่หน้าเว็บขอโหลด (ชุดทดสอบตอบด้วยหน้าแทน ดู ui-smoke.mjs) */
    this.mapRequests = [];
    /** รหัสการจองที่ลูกค้าได้ในรอบนี้ ใช้ต่อในฝั่งพนักงาน */
    this.bookingCode = '';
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
  async capture(name, { fullPage = false, keepToast = false } = {}) {
    if (!keepToast) {
      await this.page
        .waitForFunction(() => !document.querySelector('.toast'), { timeout: TOAST_GONE_TIMEOUT_MS })
        .catch(() => {});
    }
    await this.page.evaluate(() => document.fonts.ready);
    // ภาพเต็มหน้าเก็บจากต้นหน้า มิฉะนั้นแถบเมนูที่ตรึงไว้จะถูกวาดคาอยู่กลางภาพตรงตำแหน่งที่เลื่อนค้างไว้
    const scrollY = fullPage ? await this.page.evaluate(() => window.scrollY) : 0;
    if (scrollY > 0) await this.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    // เมาส์ค้างอยู่ตรงจุดที่กดครั้งล่าสุด ชิ้นที่บังเอิญเลื่อนมาอยู่ใต้เมาส์จะแสดงสภาพตอนชี้ (เช่น การ์ดห้องยกตัวขึ้น)
    // จึงย้ายเมาส์ไปมุมจอก่อน ภาพทุกภาพจึงเป็นสภาพปกติของหน้า
    await this.page.mouse.move(0, 0);
    // ภาพเคลื่อนไหวที่มีจุดจบต้องเล่นจบ และภาพเคลื่อนไหวที่เล่นวน (หน้าแรก) หยุดไว้ที่จุดเริ่มต้น ภาพจึงเหมือนเดิมทุกครั้งที่รัน
    await waitForMotionSettled(this.page);
    const resumeMotion = await freezeEndlessMotion(this.page);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    const file = `${this.viewport.name}-${name}.png`;
    // ภาพเต็มหน้าบนจอที่เมนูหลักเป็นแถบล่างตรึงกับจอ (มือถือ): ขยายจอให้สูงเท่าหน้าก่อนเก็บภาพ แถบจึงอยู่ท้ายภาพ
    // เหมือนตอนผู้ใช้เลื่อนถึงท้ายหน้า (ค่าเริ่มต้นเก็บภาพเลยขอบจอโดยไม่ขยายจอ แถบที่ตรึงไว้จะถูกวาดคากลางภาพ)
    // จอกว้างไม่มีแถบล่างจึงใช้ค่าเริ่มต้น ซึ่งไม่รวมช่องของแถบเลื่อนไว้ในภาพ
    const hasFixedBottomBar =
      fullPage &&
      (await this.page.evaluate(() => {
        const nav = document.querySelector('.app-nav');
        return nav !== null && getComputedStyle(nav).position === 'fixed';
      }));
    try {
      await this.page.screenshot({
        path: path.join(this.screenshotDir, file),
        fullPage,
        captureBeyondViewport: !hasFixedBottomBar,
      });
    } finally {
      await resumeMotion();
    }
    if (scrollY > 0) await this.page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), scrollY);
    this.screenshots.push({ file, name });
  }

  /** ภาพตอนที่รายการตรวจไม่ผ่าน เก็บนอก docs/ เพื่อใช้ไล่หาสาเหตุ */
  async captureFailure() {
    mkdirSync(this.failureDir, { recursive: true });
    const file = `${this.viewport.name}-check-${this.checks.length}.png`;
    await this.page.screenshot({ path: path.join(this.failureDir, file) }).catch(() => {});
  }

  get failedChecks() {
    return this.checks.filter((item) => !item.ok);
  }
}
