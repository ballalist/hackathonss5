/**
 * ทดสอบหน้าจอของต้นแบบบนเบราว์เซอร์จริง ที่ขนาด desktop และมือถือ
 *
 * เปิดไฟล์ที่ build แล้วใน dist/ เดินตามเส้นทางใช้งานของลูกค้าและพนักงาน ตรวจข้อความแจ้งกติกา
 * หน้าล้นจอ และการเข้าถึง (axe-core) แล้วเก็บภาพหน้าจอไว้ที่ docs/screenshots
 * พร้อมรายงานที่ docs/ui-test-results.md
 *
 * ใช้งาน: npm run test:ui
 * ต้องมี Microsoft Edge หรือ Google Chrome ในเครื่อง (หรือระบุ BROWSER_PATH) และต่ออินเทอร์เน็ตเพื่อโหลดฟอนต์
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';
import { findBrowser } from './ui-test/browser.mjs';
import { buildReport } from './ui-test/report.mjs';
import { SCENARIO, runScenario } from './ui-test/scenario.mjs';
import { TestRun } from './ui-test/test-run.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCREENSHOT_DIR = path.join(ROOT, 'docs', 'screenshots');
const REPORT_PATH = path.join(ROOT, 'docs', 'ui-test-results.md');
const FAILURE_DIR = path.join(ROOT, 'test-output');
const PREVIEW_PORT = 4317;

const VIEWPORTS = [
  { name: 'desktop', label: 'Desktop 1280×800', width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: 'mobile', label: 'มือถือ 375×812', width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

async function runViewport(browser, baseUrl, viewport) {
  console.log(`\n${viewport.label}`);
  // context ใหม่ทุกรอบ ข้อมูลในเบราว์เซอร์จึงเริ่มจากรายการตัวอย่างชุดเดิมเสมอ
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const { width, height, deviceScaleFactor, isMobile, hasTouch } = viewport;
  await page.setViewport({ width, height, deviceScaleFactor, isMobile, hasTouch });

  const run = new TestRun({ page, viewport, baseUrl, screenshotDir: SCREENSHOT_DIR, failureDir: FAILURE_DIR });
  page.on('pageerror', (error) => run.consoleErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') run.consoleErrors.push(message.text());
  });

  await runScenario(run);
  await context.close();
  return run;
}

function formatTimestamp(date) {
  return new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
    .format(date)
    .concat(' น. (เวลาไทย)');
}

async function main() {
  if (!existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('ยังไม่มี dist/ ให้รัน npm run build ก่อน หรือใช้ npm run test:ui');
  }
  mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const server = await preview({ root: ROOT, logLevel: 'error', preview: { port: PREVIEW_PORT, open: false } });
  const baseUrl = server.resolvedUrls.local[0];
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: true,
    args: ['--no-first-run', '--force-color-profile=srgb'],
  });

  const runs = [];
  let browserVersion = '';
  try {
    browserVersion = await browser.version();
    for (const viewport of VIEWPORTS) runs.push(await runViewport(browser, baseUrl, viewport));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.httpServer.close(resolve));
  }

  writeFileSync(REPORT_PATH, buildReport({ runs, browserVersion, scenario: SCENARIO, generatedAt: formatTimestamp(new Date()) }));

  const failed = runs.flatMap((run) => run.failedChecks.map((item) => `${run.viewport.label}: ${item.name}`));
  const total = runs.reduce((sum, run) => sum + run.checks.length, 0);
  console.log(`\nผ่าน ${total - failed.length}/${total} รายการ · รายงาน: docs/ui-test-results.md`);
  if (failed.length > 0) {
    console.log(`ไม่ผ่าน:\n${failed.map((line) => `  - ${line}`).join('\n')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
