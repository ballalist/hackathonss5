/**
 * ตรวจเว็บที่ขึ้นระบบแล้วด้วยคำขอ HTTP: หน้าเว็บ ไฟล์ประกอบ รุ่นที่ขึ้นอยู่ HTTPS header ความปลอดภัย และกติกาของฐานข้อมูล
 * ไม่ใช้ไลบรารีภายนอก รันได้ด้วย Node.js 18 ขึ้นไปโดยไม่ต้อง npm install
 *
 * ใช้งาน:
 *   npm run check:deploy -- --url https://devbond.space
 *
 * ตัวเลือก (ใส่เป็นตัวเลือกของคำสั่ง หรือตัวแปร environment ในวงเล็บ):
 *   --url <ที่อยู่เว็บ>        (TARGET_URL)     เว็บที่จะตรวจ
 *   --expect-commit <sha>    (EXPECT_COMMIT)  commit ที่ต้องขึ้นอยู่บนเว็บ ไม่ใส่ = ไม่ตรวจข้อนี้
 *   --wait <วินาที>          (WAIT_SECONDS)   รอให้เว็บพร้อมและขึ้นรุ่นที่ต้องการก่อนตรวจ ใช้ในขั้น deploy ของ CI
 *   --report <ไฟล์ .md>      (REPORT_PATH)    เขียนรายงานผลไว้ที่ไฟล์นี้
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DATABASE_CHECKS } from './database-check.mjs';
import { readSiteDatabase } from './firebase-site.mjs';

const REQUEST_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 5_000;
const REDIRECT_STATUSES = [301, 302, 307, 308];
const STATUS_LABEL = { pass: '✓ ผ่าน', fail: '✗ ไม่ผ่าน', skip: '– ข้าม' };

/** รายการตรวจที่ไม่เกี่ยวกับเป้าหมายนี้ (เช่น ตรวจ HTTPS กับตัวจำลองในเครื่อง) */
class Skip extends Error {}

function readOptions(argv, env) {
  const flags = new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) throw new Error(`ไม่รู้จักตัวเลือก ${arg}`);
    // รับทั้ง --url=<ค่า> และ --url <ค่า>
    const equals = arg.indexOf('=');
    if (equals > 0) flags.set(arg.slice(2, equals), arg.slice(equals + 1));
    else flags.set(arg.slice(2), argv[(index += 1)]);
  }
  const url = flags.get('url') ?? env.TARGET_URL;
  if (!url) throw new Error('ต้องระบุเว็บที่จะตรวจด้วย --url หรือตัวแปร TARGET_URL');
  const base = new URL(url);
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  return {
    base,
    expectCommit: flags.get('expect-commit') ?? env.EXPECT_COMMIT ?? '',
    waitSeconds: Number(flags.get('wait') ?? env.WAIT_SECONDS ?? 0),
    reportPath: flags.get('report') ?? env.REPORT_PATH ?? '',
  };
}

/** ข้อความบรรทัดแรกของ error พร้อมสาเหตุจากระบบเครือข่าย เช่น "fetch failed (ECONNREFUSED)" */
function firstLine(error) {
  const message = String(error instanceof Error ? error.message : error).split('\n')[0];
  const cause = error?.cause?.code ?? error?.cause?.message;
  return cause ? `${message} (${cause})` : message;
}
const short = (value) => (/^[0-9a-f]{40}$/.test(value) ? value.slice(0, 7) : value);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(url) {
  const response = await fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { 'user-agent': 'spacebar-postdeploy-check' },
  });
  return { status: response.status, headers: response.headers, body: await response.text() };
}

async function readVersion(base) {
  // ใส่เวลาในที่อยู่เพื่อไม่ให้ได้คำตอบจาก cache ระหว่างทาง
  const { status, body } = await request(new URL(`version.json?t=${Date.now()}`, base));
  expect(status === 200, `version.json ตอบ HTTP ${status}`);
  return JSON.parse(body);
}

/** รอจนเว็บตอบและ (ถ้าระบุ) ขึ้น commit ที่ต้องการ คืน true เมื่อพร้อมภายในเวลาที่กำหนด */
async function waitUntilReady({ base, expectCommit, waitSeconds }) {
  const deadline = Date.now() + waitSeconds * 1000;
  for (;;) {
    let seen;
    try {
      seen = (await readVersion(base)).commit;
      if (!expectCommit || seen === expectCommit) return true;
    } catch (error) {
      seen = firstLine(error);
    }
    if (Date.now() >= deadline) return false;
    const goal = expectCommit ? `รุ่น ${short(expectCommit)}` : 'เว็บพร้อม';
    console.log(`  รอ${goal}: ตอนนี้ได้ ${short(String(seen))}`);
    await sleep(POLL_INTERVAL_MS);
  }
}

async function runChecks({ base, expectCommit }) {
  const results = [];
  const check = async (name, body) => {
    try {
      results.push({ name, status: 'pass', detail: (await body()) ?? '' });
    } catch (error) {
      results.push({ name, status: error instanceof Skip ? 'skip' : 'fail', detail: firstLine(error) });
    }
    const last = results.at(-1);
    console.log(`  ${STATUS_LABEL[last.status]}  ${name}${last.detail ? ` — ${last.detail}` : ''}`);
  };

  let home;
  let version;
  let database = null;

  await check('หน้าแรกเปิดได้ และเป็นหน้าเว็บจองห้อง SPACEBAR', async () => {
    home = await request(base);
    expect(home.status === 200, `หน้าแรกตอบ HTTP ${home.status}`);
    expect(home.body.includes('<div id="root">'), 'ไม่พบจุดวางแอป (#root) ในหน้าแรก');
    expect(home.body.includes('จองห้องประชุม SPACEBAR'), 'ไม่พบชื่อเว็บในหน้าแรก');
    return `HTTP 200 · ${home.body.length} ตัวอักษร`;
  });

  await check('ไฟล์ script และ style ที่หน้าแรกอ้างถึงโหลดได้ และเก็บ cache ได้ยาว', async () => {
    expect(home?.status === 200, 'หน้าแรกเปิดไม่ได้ จึงไม่มีรายชื่อไฟล์ให้ตรวจ');
    const assets = [...home.body.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
      .map((match) => new URL(match[1], base))
      .filter((url) => url.origin === base.origin);
    expect(assets.length >= 2, `พบไฟล์ประกอบเพียง ${assets.length} ไฟล์`);
    for (const url of assets) {
      const asset = await request(url);
      expect(asset.status === 200, `${url.pathname} ตอบ HTTP ${asset.status}`);
      const cache = asset.headers.get('cache-control') ?? '';
      expect(/max-age=31536000/.test(cache), `${url.pathname} มี cache-control เป็น "${cache}"`);
    }
    return assets.map((url) => url.pathname.split('/').pop()).join(', ');
  });

  await check(
    expectCommit ? `รุ่นที่ขึ้นอยู่ตรงกับ commit ${short(expectCommit)}` : 'อ่านข้อมูลรุ่นของเว็บได้ (version.json)',
    async () => {
      version = await readVersion(base);
      expect(typeof version.commit === 'string' && version.commit.length > 0, 'version.json ไม่มี commit');
      if (expectCommit) expect(version.commit === expectCommit, `เว็บยังเป็น commit ${short(version.commit)}`);
      return `version ${version.version} · commit ${short(version.commit)} · build ${version.builtAt}`;
    },
  );

  await check('ข้อมูลรุ่นไม่ถูกเก็บ cache ขั้นตรวจจึงเห็นรุ่นที่ขึ้นอยู่จริง', async () => {
    const { status, headers } = await request(new URL('version.json', base));
    const cache = headers.get('cache-control') ?? '';
    expect(status === 200, `version.json ตอบ HTTP ${status}`);
    expect(/no-store/.test(cache), `cache-control: "${cache}"`);
    return `cache-control: ${cache}`;
  });

  await check('เส้นทางที่ไม่มีอยู่ตอบ 404 ไม่ส่งหน้าอื่นมาแทน', async () => {
    const missing = await request(new URL('__postdeploy-check-missing__', base));
    expect(missing.status === 404, `ตอบ HTTP ${missing.status}`);
  });

  await check('เข้าด้วย http:// แล้วถูกส่งต่อไป https://', async () => {
    if (base.protocol !== 'https:') throw new Skip('เป้าหมายไม่ใช่ HTTPS (ใช้ตอนทดสอบกับตัวจำลองในเครื่อง)');
    const plain = await request(`http://${base.host}${base.pathname}`);
    const location = plain.headers.get('location') ?? '';
    expect(REDIRECT_STATUSES.includes(plain.status), `http:// ตอบ HTTP ${plain.status} ไม่ได้ส่งต่อ`);
    expect(location.startsWith('https://'), `ส่งต่อไป "${location}"`);
    return `HTTP ${plain.status} → ${location}`;
  });

  const header = (name) => home?.headers.get(name) ?? '';
  const headerCheck = (label, name, isValid) =>
    check(label, async () => {
      expect(home, 'หน้าแรกเปิดไม่ได้');
      expect(isValid(header(name)), `${name}: "${header(name)}"`);
      return `${name}: ${header(name).slice(0, 70)}`;
    });

  await headerCheck('บังคับใช้ HTTPS ในครั้งถัดไป (HSTS)', 'strict-transport-security', (value) => /max-age=\d{7,}/.test(value));
  await headerCheck('จำกัดแหล่งที่หน้าเว็บโหลดได้ (CSP)', 'content-security-policy', (value) =>
    value.includes("default-src 'self'") && value.includes("frame-ancestors 'none'"),
  );
  await headerCheck('ห้ามเบราว์เซอร์เดาชนิดไฟล์เอง', 'x-content-type-options', (value) => value === 'nosniff');
  await headerCheck('ห้ามนำหน้าเว็บไปฝังในเว็บอื่น', 'x-frame-options', (value) => value.toUpperCase() === 'DENY');
  await headerCheck('ไม่ส่งที่อยู่หน้าเต็มไปให้เว็บอื่น', 'referrer-policy', (value) => value.includes('strict-origin'));
  await headerCheck('หน้าแรกไม่ค้างรุ่นเก่าใน cache', 'cache-control', (value) => /no-cache|no-store/.test(value));
  await headerCheck('ไม่เปิดเผยรุ่นของเว็บเซิร์ฟเวอร์', 'server', (value) => !/\d+\.\d+/.test(value));

  const BROWSER_ONLY = 'เว็บชุดนี้เก็บรายการจองในเบราว์เซอร์';
  await check('เว็บเก็บรายการจองในฐานข้อมูล และรู้ว่าต้องต่อโปรเจกต์ไหน', async () => {
    const usesDatabase = version?.database === 'firestore';
    database = await readSiteDatabase(base);
    if (!usesDatabase && !database) throw new Skip(BROWSER_ONLY);
    expect(usesDatabase, 'เว็บชุดนี้ build โดยไม่ได้ตั้ง APP_DATABASE=firestore รายการจองจึงอยู่ในเบราว์เซอร์ของผู้ใช้แต่ละคน');
    expect(database, 'host ไม่ได้บอกโปรเจกต์ Firebase ที่ /__/firebase/init.json');
    return `Cloud Firestore ของโปรเจกต์ ${database.projectId}`;
  });
  for (const [name, run] of DATABASE_CHECKS) {
    await check(name, async () => {
      if (!database) throw new Skip(BROWSER_ONLY);
      return run(database);
    });
  }

  return { results, version };
}

function formatTimestamp(date) {
  return new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
    .format(date)
    .concat(' น. (เวลาไทย)');
}

function buildReport({ base, results, version }) {
  const row = (cells) => `| ${cells.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`;
  const passed = results.filter((item) => item.status === 'pass').length;
  const skipped = results.filter((item) => item.status === 'skip').length;
  return [
    '# ผลตรวจเว็บหลังขึ้นระบบด้วยคำขอ HTTP',
    '',
    'ไฟล์นี้สร้างโดย `npm run check:deploy` (scripts/postdeploy-check.mjs) อย่าแก้ด้วยมือ รันใหม่แล้วไฟล์จะถูกเขียนทับ',
    '',
    `- ตรวจเมื่อ: ${formatTimestamp(new Date())}`,
    `- เว็บที่ตรวจ: ${base.href}`,
    `- รุ่นที่ขึ้นอยู่: ${version ? `version ${version.version} · commit ${version.commit} · build ${version.builtAt}` : 'อ่านไม่ได้'}`,
    `- ผล: ผ่าน ${passed}/${results.length - skipped} รายการ${skipped > 0 ? ` (ข้าม ${skipped})` : ''}`,
    '',
    row(['#', 'รายการตรวจ', 'ผล', 'รายละเอียด']),
    row(['---', '---', '---', '---']),
    ...results.map((item, index) => row([index + 1, item.name, STATUS_LABEL[item.status], item.detail || '—'])),
    '',
  ].join('\n');
}

async function main() {
  const options = readOptions(process.argv.slice(2), process.env);
  console.log(`ตรวจ ${options.base.href}`);

  if (options.waitSeconds > 0 && !(await waitUntilReady(options))) {
    console.log(`  ครบ ${options.waitSeconds} วินาทีแล้วเว็บยังไม่พร้อม จะตรวจตามสภาพที่เป็นอยู่`);
  }

  const { results, version } = await runChecks(options);

  if (options.reportPath) {
    mkdirSync(path.dirname(path.resolve(options.reportPath)), { recursive: true });
    writeFileSync(options.reportPath, buildReport({ base: options.base, results, version }));
  }

  const failed = results.filter((item) => item.status === 'fail');
  const counted = results.filter((item) => item.status !== 'skip').length;
  console.log(`\nผ่าน ${counted - failed.length}/${counted} รายการ${options.reportPath ? ` · รายงาน: ${options.reportPath}` : ''}`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(firstLine(error));
  process.exitCode = 1;
});
