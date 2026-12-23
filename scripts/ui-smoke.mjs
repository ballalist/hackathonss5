/**
 * ทดสอบหน้าจอของต้นแบบบนเบราว์เซอร์จริง ที่ขนาด desktop และมือถือ
 *
 * เดินตามเส้นทางใช้งานของผู้มาใหม่ ลูกค้า และพนักงาน ตรวจข้อความแจ้งกติกา หน้าล้นจอ และการเข้าถึง (axe-core)
 * แล้วเก็บภาพหน้าจอพร้อมรายงาน ทดสอบได้สองเป้าหมาย:
 *
 *   npm run test:ui
 *     ไฟล์ที่ build แล้วใน dist/ (เก็บข้อมูลในเบราว์เซอร์)
 *     → รายงานที่ docs/ui-test-results.md ภาพที่ docs/screenshots
 *
 *   npm run test:ui:deployed -- --url https://devbond.space      (หรือตั้งตัวแปร TARGET_URL)
 *     เว็บที่ขึ้นระบบแล้ว หรือเว็บบนตัวจำลองของ Firebase (เก็บข้อมูลใน Firestore)
 *     → รายงานที่ docs/postdeploy/ui-test-results.md ภาพที่ docs/postdeploy/screenshots
 *
 * เว็บที่ใช้ฐานข้อมูลมีเส้นทางทดสอบเพิ่ม: เปิดจากสามเครื่องพร้อมกันแล้วตรวจว่าเห็นข้อมูลชุดเดียวกัน (ui-test/shared-data.mjs)
 * การทดสอบเว็บจริงใช้พื้นที่ทดลอง (เปิดด้วย ?demoNow=) ซึ่งแยกจากการจองของร้านและถูกลบเองภายใน 7 วัน
 * จึงไม่ทิ้งรายการจองไว้ให้ร้านหรือลูกค้าเห็น
 *
 * ต้องมี Microsoft Edge หรือ Google Chrome ในเครื่อง (หรือระบุ BROWSER_PATH) การทดสอบไฟล์ใน dist/ ไม่ต้องต่ออินเทอร์เน็ต
 *
 * แผนที่ Google บนหน้าแรก: ชุดทดสอบไม่เรียก Google จริง แต่ดักคำขอของกรอบแผนที่แล้วตอบด้วยหน้าแทน
 * ผลจึงไม่ขึ้นกับเครือข่ายหรือการเปลี่ยนแปลงของ Google ส่วนที่ยังตรวจอยู่คือหน้าเว็บขอที่อยู่ที่ถูกต้อง
 * และ CSP ของเว็บยอมให้ฝังโดเมนนั้น (ถ้า CSP ไม่ยอม เบราว์เซอร์จะบล็อกก่อนถึงขั้นดักคำขอ และขึ้น error ใน console)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';
import { readSiteDatabase } from './firebase-site.mjs';
import { WAIT, findBrowser } from './ui-test/browser.mjs';
import { buildReport } from './ui-test/report.mjs';
import { runScenario } from './ui-test/scenario.mjs';
import { runSharedDataScenario } from './ui-test/shared-data.mjs';
import { SCENARIO } from './ui-test/steps.mjs';
import { TestRun } from './ui-test/test-run.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FAILURE_DIR = path.join(ROOT, 'test-output');
const PREVIEW_PORT = 4317;
const VERSION_TIMEOUT_MS = 15_000;
/**
 * เว็บที่ใช้ฐานข้อมูลต้องรอเครือข่ายหรือตัวจำลองที่เพิ่งเปิด และเครื่องของ CI ช้ากว่าเครื่องนักพัฒนา
 * ตั้งให้นานกว่าที่หน้าเว็บยอมรอเอง (โหลด 15 วินาที บันทึก 20 วินาที) ถ้าช้าเกินนั้น ภาพของข้อที่ไม่ผ่านจะมีข้อความของหน้าเว็บบอกสาเหตุ
 */
const DATABASE_WAIT_MS = 25_000;

/**
 * back/forward cache ของเบราว์เซอร์เก็บหน้าที่เพิ่งออกไว้ทั้งหน้า รวมถึงสายที่หน้านั้นเปิดฟังฐานข้อมูลอยู่
 * ชุดทดสอบเปิดหน้าใหม่ถี่มาก ตัวจำลอง Firestore ใช้ HTTP/1.1 ซึ่งเบราว์เซอร์เปิดได้ครั้งละ 6 สายต่อ host
 * สายที่ค้างจึงเต็มโควตาจนหน้าถัดไปรอนานเป็นนาที (ฐานข้อมูลจริงใช้ HTTP/2 ทุกคำขอใช้สายเดียวกัน ไม่มีเพดานนี้)
 */
const NO_KEPT_PAGES = '--disable-features=BackForwardCache';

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

/**
 * เปิดเบราว์เซอร์ที่ไม่มีข้อมูลเดิมเหมือนเครื่องใหม่ (คนละ context ไม่เห็น localStorage และ cookie ของกัน)
 * ทุกรอบจึงเริ่มจากรายการตัวอย่างชุดเดิมเสมอ
 */
async function openDevice(browser, viewport) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const { width, height, deviceScaleFactor, isMobile, hasTouch } = viewport;
  await page.setViewport({ width, height, deviceScaleFactor, isMobile, hasTouch });
  // ผลทดสอบต้องไม่ขึ้นกับการตั้งค่าของเครื่องที่รัน (เช่น Windows ที่ปิด Animation effects ทำให้เบราว์เซอร์รายงานว่า
  // ผู้ใช้ขอลดการเคลื่อนไหว) จึงกำหนดว่าไม่ได้ขอลด เหมือนผู้ใช้ส่วนใหญ่ ส่วนกรณีที่ขอลดมีรายการตรวจของตัวเองในเส้นทางทดสอบ
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  return { context, page };
}

async function runViewport(browser, baseUrl, viewport, screenshotDir) {
  console.log(`\n${viewport.label}`);
  const { context, page } = await openDevice(browser, viewport);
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
  run.watchConsole(page);

  await runScenario(run);
  await context.close();
  return run;
}

/**
 * เว็บที่ใช้ฐานข้อมูล: เปิดจากสามเครื่องพร้อมกัน
 * บนตัวจำลองใช้ข้อมูลหลักของร้านกับเวลาจริง ส่วนเว็บจริงใช้พื้นที่ทดลอง เพื่อไม่แตะการจองของร้าน
 */
async function runSharedData(browser, baseUrl, database, screenshotDir) {
  const label = 'สามเครื่องพร้อมกัน';
  console.log(`\n${label}`);
  const [desktop, mobile] = VIEWPORTS;
  const booker = await openDevice(browser, mobile);
  const other = await openDevice(browser, desktop);
  const staff = await openDevice(browser, desktop);
  const devices = { booker: booker.page, other: other.page, staff: staff.page };
  const run = new TestRun({
    page: devices.booker,
    otherPages: [devices.other, devices.staff],
    viewport: { name: 'shared', label },
    baseUrl,
    screenshotDir,
    failureDir: FAILURE_DIR,
  });
  Object.values(devices).forEach((page) => run.watchConsole(page));

  const sandbox = !database.isEmulator;
  await runSharedDataScenario(run, {
    devices,
    siteUrl: sandbox ? `${baseUrl}?demoNow=${SCENARIO.demoNow}` : baseUrl,
    sandbox,
  });
  await Promise.all([booker, other, staff].map(({ context }) => context.close()));
  return run;
}

/** ฐานข้อมูลที่เว็บเป้าหมายใช้ หรือ null เมื่อเว็บนั้น build ให้เก็บข้อมูลในเบราว์เซอร์ */
async function findDatabase(version, isDeployed, baseUrl) {
  if (version?.database !== 'firestore') return null;
  if (!isDeployed) {
    throw new Error(
      'dist/ ชุดนี้ build ให้ใช้ Firestore (APP_DATABASE=firestore) ต้องทดสอบผ่านตัวจำลองของ Firebase ดู docs/database.md',
    );
  }
  const database = await readSiteDatabase(baseUrl);
  if (!database) throw new Error(`${baseUrl} build ให้ใช้ Firestore แต่ host ไม่ได้บอกโปรเจกต์ Firebase`);
  return database;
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
  const version = isDeployed
    ? await readDeployedVersion(targetUrl)
    : JSON.parse(readFileSync(path.join(ROOT, 'dist', 'version.json'), 'utf8'));
  if (isDeployed) console.log(`ทดสอบเว็บที่ขึ้นระบบแล้ว: ${targetUrl}`);

  const runs = [];
  let sharedRun = null;
  let database = null;
  let browser;
  let browserVersion = '';
  try {
    database = await findDatabase(version, isDeployed, baseUrl);
    browser = await puppeteer.launch({
      executablePath: findBrowser(),
      headless: true,
      // เครื่องของ CI ไม่มี sandbox ของระบบให้ Chrome ใช้
      args: ['--no-first-run', '--force-color-profile=srgb', NO_KEPT_PAGES, ...(process.env.CI ? ['--no-sandbox'] : [])],
    });
    browserVersion = await browser.version();
    if (database) {
      WAIT.timeout = DATABASE_WAIT_MS;
      sharedRun = await runSharedData(browser, baseUrl, database, screenshotDir);
    }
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
    buildReport({
      runs,
      sharedRun,
      browserVersion,
      scenario: SCENARIO,
      generatedAt: formatTimestamp(new Date()),
      target: isDeployed ? { kind: 'deployed', url: targetUrl, version, database } : { kind: 'local' },
    }),
  );

  const allRuns = sharedRun ? [sharedRun, ...runs] : runs;
  const failed = allRuns.flatMap((run) => run.failedChecks.map((item) => `${run.viewport.label}: ${item.name}`));
  const total = allRuns.reduce((sum, run) => sum + run.checks.length, 0);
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
