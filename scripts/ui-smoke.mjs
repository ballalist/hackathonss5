/**
 * ทดสอบหน้าจอของต้นแบบบนเบราว์เซอร์จริง ที่ขนาด desktop และมือถือ
 *
 * เดินตามเส้นทางใช้งานของผู้มาใหม่ ลูกค้า และพนักงาน ตรวจข้อความแจ้งกติกา หน้าล้นจอ และการเข้าถึง (axe-core)
 * แล้วเก็บภาพหน้าจอพร้อมรายงาน ทดสอบได้สองเป้าหมาย:
 *
 *   npm run test:ui
 *     ไฟล์ที่ build แล้วใน dist/  → รายงานที่ docs/ui-test-results.md ภาพที่ docs/screenshots
 *
 *   npm run test:ui:deployed -- --url https://devbond.space      (หรือตั้งตัวแปร TARGET_URL)
 *     เว็บที่ขึ้นระบบแล้ว        → รายงานที่ docs/postdeploy/ui-test-results.md ภาพที่ docs/postdeploy/screenshots
 *
 * ข้อมูลของเว็บเก็บในเบราว์เซอร์ที่ใช้ทดสอบเท่านั้น การทดสอบเว็บจริงจึงไม่ทิ้งรายการจองไว้ให้ผู้ใช้อื่นเห็น
 * ต้องมี Microsoft Edge หรือ Google Chrome ในเครื่อง (หรือระบุ BROWSER_PATH) การทดสอบไฟล์ใน dist/ ไม่ต้องต่ออินเทอร์เน็ต
 *
 * แผนที่ Google บนหน้าแรก: ชุดทดสอบไม่เรียก Google จริง แต่ดักคำขอของกรอบแผนที่แล้วตอบด้วยหน้าแทน
 * ผลจึงไม่ขึ้นกับเครือข่ายหรือการเปลี่ยนแปลงของ Google ส่วนที่ยังตรวจอยู่คือหน้าเว็บขอที่อยู่ที่ถูกต้อง
 * และ CSP ของเว็บยอมให้ฝังโดเมนนั้น (ถ้า CSP ไม่ยอม เบราว์เซอร์จะบล็อกก่อนถึงขั้นดักคำขอ และขึ้น error ใน console)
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
const FAILURE_DIR = path.join(ROOT, 'test-output');
const PREVIEW_PORT = 4317;
const VERSION_TIMEOUT_MS = 15_000;

const GOOGLE_MAPS_URL = 'https://www.google.com/maps';
const MAP_STAND_IN = `<!doctype html>
<html lang="th">
  <head>
    <meta charset="utf-8" />
    <title>แผนที่ (หน้าแทนของชุดทดสอบ)</title>
  </head>
  <body style="margin:0;height:100vh;display:grid;place-items:center;text-align:center;background:#e2e8f0;color:#0f172a;font:14px/1.6 sans-serif">
    <p style="margin:0;padding:16px">แผนที่ Google<br />ชุดทดสอบแสดงหน้านี้แทน ไม่เรียก Google จริง</p>
  </body>
</html>`;

const VIEWPORTS = [
  { name: 'desktop', label: 'Desktop 1280×800', width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: 'mobile', label: 'มือถือ 375×812', width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

/** ที่อยู่เว็บที่ขึ้นระบบแล้ว จาก --url หรือ TARGET_URL คืนค่าว่างเมื่อทดสอบไฟล์ใน dist/ */
function readTargetUrl(argv, env) {
  // รับทั้ง --url=<ค่า> และ --url <ค่า>
  const flagIndex = argv.findIndex((arg) => arg === '--url' || arg.startsWith('--url='));
  const flag = argv[flagIndex] ?? '';
  const fromFlag = flag.startsWith('--url=') ? flag.slice('--url='.length) : (argv[flagIndex + 1] ?? '');
  const raw = ((flagIndex < 0 ? '' : fromFlag) || env.TARGET_URL || '').trim();
  if (!raw) return '';
  const url = new URL(raw);
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

/** ที่เก็บผลของแต่ละเป้าหมาย แยกกันเพื่อไม่ให้ผลของเว็บจริงเขียนทับผลของไฟล์ที่ build ในเครื่อง */
function outputPaths(isDeployed) {
  const dir = isDeployed ? path.join(ROOT, 'docs', 'postdeploy') : path.join(ROOT, 'docs');
  return {
    screenshotDir: path.join(dir, 'screenshots'),
    reportPath: path.join(dir, 'ui-test-results.md'),
    reportLabel: path.relative(ROOT, path.join(dir, 'ui-test-results.md')).replaceAll('\\', '/'),
  };
}

async function readDeployedVersion(baseUrl) {
  try {
    const response = await fetch(new URL(`version.json?t=${Date.now()}`, baseUrl), {
      signal: AbortSignal.timeout(VERSION_TIMEOUT_MS),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function closeServer(httpServer) {
  // การเชื่อมต่อที่เบราว์เซอร์เปิดค้างไว้ทำให้ close() ไม่จบ จึงตัดทิ้งก่อน
  httpServer.closeAllConnections?.();
  return new Promise((resolve) => httpServer.close(resolve));
}

async function runViewport(browser, baseUrl, viewport, screenshotDir) {
  console.log(`\n${viewport.label}`);
  // context ใหม่ทุกรอบ ข้อมูลในเบราว์เซอร์จึงเริ่มจากรายการตัวอย่างชุดเดิมเสมอ
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const { width, height, deviceScaleFactor, isMobile, hasTouch } = viewport;
  await page.setViewport({ width, height, deviceScaleFactor, isMobile, hasTouch });
  // ผลทดสอบต้องไม่ขึ้นกับการตั้งค่าของเครื่องที่รัน (เช่น Windows ที่ปิด Animation effects ทำให้เบราว์เซอร์รายงานว่า
  // ผู้ใช้ขอลดการเคลื่อนไหว) จึงกำหนดว่าไม่ได้ขอลด เหมือนผู้ใช้ส่วนใหญ่ ส่วนกรณีที่ขอลดมีรายการตรวจของตัวเองในเส้นทางทดสอบ
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

  const run = new TestRun({ page, viewport, baseUrl, screenshotDir, failureDir: FAILURE_DIR });
  // ตอบคำขอของกรอบแผนที่ด้วยหน้าแทน คำขออื่นปล่อยผ่านตามปกติ
  // (คำขอที่ค้างตอนหน้าเปลี่ยนไปแล้วตอบไม่ได้ ไม่ถือเป็นข้อผิดพลาดของการทดสอบ)
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith(GOOGLE_MAPS_URL)) {
      run.mapRequests.push(request.url());
      request.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: MAP_STAND_IN }).catch(() => {});
    } else {
      request.continue().catch(() => {});
    }
  });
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
  const targetUrl = readTargetUrl(process.argv.slice(2), process.env);
  const isDeployed = targetUrl !== '';
  const { screenshotDir, reportPath, reportLabel } = outputPaths(isDeployed);

  if (!isDeployed && !existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('ยังไม่มี dist/ ให้รัน npm run build ก่อน หรือใช้ npm run test:ui');
  }
  mkdirSync(screenshotDir, { recursive: true });

  const server = isDeployed
    ? null
    : await preview({ root: ROOT, logLevel: 'error', preview: { port: PREVIEW_PORT, open: false } });
  const baseUrl = isDeployed ? targetUrl : server.resolvedUrls.local[0];
  const target = isDeployed
    ? { kind: 'deployed', url: targetUrl, version: await readDeployedVersion(targetUrl) }
    : { kind: 'local' };
  if (isDeployed) console.log(`ทดสอบเว็บที่ขึ้นระบบแล้ว: ${targetUrl}`);

  const runs = [];
  let browser;
  let browserVersion = '';
  try {
    browser = await puppeteer.launch({
      executablePath: findBrowser(),
      headless: true,
      // เครื่องของ CI ไม่มี sandbox ของระบบให้ Chrome ใช้
      args: ['--no-first-run', '--force-color-profile=srgb', ...(process.env.CI ? ['--no-sandbox'] : [])],
    });
    browserVersion = await browser.version();
    for (const viewport of VIEWPORTS) runs.push(await runViewport(browser, baseUrl, viewport, screenshotDir));
  } finally {
    // ปิด server ทดสอบเสมอ แม้เปิดเบราว์เซอร์ไม่ได้ ไม่เช่นนั้นคำสั่งจะค้างแทนที่จะจบด้วย error
    try {
      await browser?.close();
    } finally {
      if (server) await closeServer(server.httpServer);
    }
  }

  writeFileSync(
    reportPath,
    buildReport({ runs, browserVersion, scenario: SCENARIO, generatedAt: formatTimestamp(new Date()), target }),
  );

  const failed = runs.flatMap((run) => run.failedChecks.map((item) => `${run.viewport.label}: ${item.name}`));
  const total = runs.reduce((sum, run) => sum + run.checks.length, 0);
  console.log(`\nผ่าน ${total - failed.length}/${total} รายการ · รายงาน: ${reportLabel}`);
  if (failed.length > 0) {
    console.log(`ไม่ผ่าน:\n${failed.map((line) => `  - ${line}`).join('\n')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
