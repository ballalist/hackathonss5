/**
 * เส้นทางใช้งานที่ชุดทดสอบเดินตาม:
 * ผู้มาใหม่เปิดหน้าแรกแล้วกดไปจอง → ลูกค้าค้นหาและจองห้อง → พนักงานเข้าสู่ระบบแล้วจัดการรายการ
 * → เจ้าของร้านเข้าสู่ระบบแล้วตัดสิน → ลูกค้าเห็นผล
 * ใช้ชุดเดียวกันทั้งขนาด desktop และมือถือ
 */
import {
  assert,
  chooseChip,
  click,
  clickButton,
  replaceText,
  setDate,
  waitForFocus,
  waitForGone,
  waitForScrolledTo,
  waitForSelector,
  waitForText,
  waitUntil,
} from './browser.mjs';
import { measureTextContrast } from './contrast.mjs';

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

/** รายการในข้อมูลตัวอย่าง (src/data/seedBookings.ts) ที่แต่ละขั้นใช้ */
const SEED = {
  /** ยืนยันแล้ว เริ่ม 15:00 ยังไม่ได้รับมัดจำ: เช็กอินได้ตั้งแต่ 14:45 */
  checkIn: 'SB-D0C2',
  /** เริ่ม 13:00 ยังไม่เช็กอินและยังเหลือเวลาจอง: บันทึกไม่มาตามนัดแบบกันห้องไว้ แล้วปล่อยห้องภายหลัง */
  noShowInProgress: { code: 'SB-D0A2', customer: 'คุณพิม' },
  /** ของเมื่อวาน เลยเวลาจองแล้วแต่สถานะยังค้าง */
  noShowOverdue: 'SB-P1B1',
  /** คำขอรอยืนยันของวันนี้ 17:30 ที่ร้านปฏิเสธ */
  rejected: { code: 'SB-D0A3', customer: 'คุณจูน' },
  /** พรุ่งนี้ 13:00–14:30 ห้อง Shift รับมัดจำแล้ว: ลูกค้าค้นหาด้วยรหัสแล้วยกเลิกเอง */
  lookup: { code: 'SB-D1B1', phone: '0800000122' },
};

/**
 * บัญชีสาธิตของหน้าพนักงานที่ชุดทดสอบใช้ ค่าเดียวกับ src/data/staffAccounts.ts และตารางใน README
 * (ชุดทดสอบเป็น JavaScript ที่รันนอก Vite จึงนำเข้าไฟล์ TypeScript นั้นตรง ๆ ไม่ได้ ถ้าค่าไม่ตรงกัน ขั้นเข้าสู่ระบบจะไม่ผ่าน)
 * เวลาร้านจำลอง 14:50 น. อยู่ในกะบ่าย
 */
const ACCOUNTS = {
  afternoon: { username: 'afternoon', password: 'demo-afternoon', name: 'พนักงานกะบ่าย' },
  owner: { username: 'owner', password: 'demo-owner', name: 'พี่แนน (เจ้าของร้าน)' },
};

/** ข้อมูลสมมติที่กรอกระหว่างทดสอบ */
const WEB_CUSTOMER = { name: 'คุณทดสอบ ระบบ', phone: '0811112222', note: 'ขอจอโปรเจกเตอร์' };
const LINE_CUSTOMER = { name: 'คุณไลน์ ทดสอบ', phone: '0822223333', lineName: 'line.test' };

const MINUTE = { ten: 600, fourteen: 840, fifteen: 900 };
const SUBMIT_REQUEST = '.details-form button[type="submit"]';
const DIALOG = 'dialog[open]';
const DIALOG_SUBMIT = 'dialog[open] button[type="submit"]';
const LOGIN_SUBMIT = '.staff-login button[type="submit"]';
/** สิ่งที่เห็นได้เฉพาะเมื่อเข้าสู่ระบบแล้ว */
const STAFF_ONLY = ['.staff-head', '#queue-title', '#rooms-now-title', '.schedule', '.booking-table', '.app-nav__count'];

/** หน้าแรก (landing): จำนวนห้องมาจาก src/data/rooms.ts และจำนวนภาพมาจาก src/features/landing/photos.ts */
const HOME = {
  hero: 'section[aria-labelledby="home-title"]',
  rooms: 'section[aria-labelledby="home-rooms-title"]',
  location: 'section[aria-labelledby="home-location-title"]',
  closing: 'section[aria-labelledby="home-closing-title"]',
  /** ช่วงกลางของหน้าที่ใช้พื้นหลังแสงสี */
  flow: '.landing-flow',
  /** แถบทางลัดที่ลอยตามจอ */
  dock: '.landing-dock__bar',
  /** ส่วนของหน้าที่เป็นจุดหยุดของการสแนป: top, rooms, how, gallery, location, closing */
  panel: (id) => `[data-landing-panel="${id}"]`,
  jumpLink: (section) => `a.landing-jump[href="#home/${section}"]`,
  currentJumpLink: (section) => `a.landing-jump[href="#home/${section}"][aria-current="location"]`,
  title: (section) => `#home-${section}-title`,
  mapGuard: '.landing-map__guard',
  roomCount: 4,
  photoCount: 10,
};

/** ส่วนของหน้าแรกที่มีข้อความอยู่เหนือภาพพื้นหลัง */
const PHOTO_BACKDROP_SECTIONS = [
  { label: 'ส่วนแรก', selector: HOME.hero },
  { label: 'แถบปิดท้าย', selector: HOME.closing },
];
/** ความต่างสีขั้นต่ำของข้อความตาม WCAG 1.4.3 ใช้เกณฑ์ของข้อความขนาดปกติกับทุกข้อความ */
const MIN_TEXT_CONTRAST = 4.5;
/** จังหวะที่แสงเรืองรอบปุ่มจองสว่างที่สุด และส่องถึงปุ่มที่อยู่ข้างกัน (keyframes landing-halo ใน src/styles/landing-effects.css) */
const HALO_PEAK = 0.6;

/** แผ่นกระจกฝ้าและข้อความที่อยู่เหนือพื้นหลังแสงสีของช่วงกลางหน้า (ตัวแทนของแต่ละแบบ) */
const AURORA_SURFACES = [
  { label: 'หัวข้อของส่วน', selector: `${HOME.rooms} .landing-head` },
  { label: 'การ์ดห้อง', selector: `${HOME.rooms} article` },
  { label: 'กล่องปุ่มดูห้องว่าง', selector: '.landing-callout' },
  { label: 'การ์ดขั้นตอน', selector: '.landing-steps' },
  { label: 'ปุ่มรองบนพื้นหลัง', selector: '.landing-cta--frost' },
  { label: 'การ์ดจุดเด่น', selector: '.landing-feature' },
  { label: 'การ์ดที่ตั้ง', selector: `${HOME.location} .landing-frost` },
  { label: 'ป้ายบนแผนที่', selector: '.landing-map__hint' },
];

/**
 * พื้นหลังกรณีแย่ที่สุดของแผ่นกระจกแต่ละแบบ ใช้เฉพาะระหว่างวัดความต่างสี (ดู measureTextContrast)
 * ข้อความบนกระจกเป็นสีอ่อนทั้งหมด กรณีแย่ที่สุดจึงเป็นตอนที่สิ่งที่อยู่ข้างหลังสว่างที่สุด
 */
const WORST_BACKDROP = {
  /** พื้นหลังแสงสีทั้งผืนเป็นสีที่สว่างที่สุดที่มันแสดงได้ ภาพถ่ายและแผนที่เป็นสีขาว */
  aurora: (peakColor) => `
    .landing-backdrop { visibility: hidden !important; }
    .landing-flow { background-color: ${peakColor} !important; }
    figure.landing-photo, .landing-map { background: #fff !important; }
    figure.landing-photo > :not(figcaption), .landing-map > :not(.landing-map__guard) { visibility: hidden !important; }
  `,
  /** แถบทางลัด: เนื้อหาที่เลื่อนผ่านข้างหลังมีภาพถ่าย จึงแทนทุกอย่างข้างหลังด้วยสีขาว */
  dock: `
    .app, .landing-flow { background-color: #fff !important; }
    .landing-hero, .landing-flow > :not(.landing-dock) { visibility: hidden !important; }
  `,
  /** แถบบนและแถบเมนูล่างของแอป: เหตุผลเดียวกับแถบทางลัด */
  appBars: `
    .app { background-color: #fff !important; }
    main, .app-footer { visibility: hidden !important; }
  `,
};

/** การเลื่อนแบบนุ่มนวลต้องผ่านตำแหน่งระหว่างทางอย่างน้อยเท่านี้ การกระโดดทันทีมีแค่ต้นทางกับปลายทาง */
const MIN_GLIDE_POSITIONS = 10;
/** เวลาที่การสแนปยังกลืนเหตุการณ์ของล้อหลังเลื่อนถึงจุดหยุด (LOCK_TAIL_MS ใน landingScroll.ts) บวกเผื่อ */
const WHEEL_LOCK_MS = 300;

const roomCard = (roomId) => `article[aria-labelledby="room-${roomId}-name"]`;
const statusCard = (code) => `article[aria-labelledby="booking-${code}-heading"]`;

export async function runScenario(run) {
  await visitorSeesLandingPage(run);
  await customerBooksRoom(run);
  await staffHandlesBookings(run);
  await customerSeesOutcome(run);
  await rulesPageSeparatesAssumptions(run);
  await narrowestScreenStillFits(run);
  summarizeAudits(run);
}

function goTo(page, route) {
  return click(page, `a.app-nav__link[href="#${route}"]`);
}

/**
 * เปิดที่อยู่นั้นด้วยการโหลดหน้าใหม่ทั้งหน้า
 * ไปหน้าเปล่าก่อน เพราะที่อยู่ที่ต่างจากหน้าปัจจุบันแค่ส่วนหลัง # ไม่ทำให้เบราว์เซอร์โหลดหน้าใหม่
 */
async function openFresh(page, url) {
  await page.goto('about:blank');
  return page.goto(url, { waitUntil: 'domcontentloaded' });
}

function waitForSectionShown(page, section) {
  return Promise.all([
    waitForFocus(page, `หัวข้อของส่วน ${section}`, (selector) => document.activeElement?.matches(selector), HOME.title(section)),
    waitForScrolledTo(page, HOME.title(section)),
  ]);
}

/**
 * รอจนหน้าแรกอยู่ในสถานะที่ระบุ: "on" คือมีภาพเคลื่อนไหวของ CSS เล่นอยู่ "off" คือไม่มีเลย
 * (ไม่นับ transition สั้น ๆ ตอนชี้หรือกดปุ่ม)
 */
function waitForLandingMotion(page, state) {
  return waitUntil(
    page,
    `ภาพเคลื่อนไหวของหน้าแรกเป็น "${state}"`,
    (expected) => {
      const isPlaying = document
        .getAnimations()
        .some((animation) => animation instanceof CSSAnimation && animation.playState === 'running');
      return document.querySelector('.landing')?.dataset.motion === expected && isPlaying === (expected === 'on');
    },
    state,
  );
}

/** ปัดลงหนึ่งตำแหน่งทศนิยม ตัวเลขในรายงานจึงไม่สูงกว่าค่าที่วัดได้จริง */
function formatRatio(ratio) {
  return `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;
}

/**
 * รอจนขอบบนของส่วนนั้นชิดขอบบนของพื้นที่ที่มองเห็น (ใต้แถบบนเมื่อแถบบนตรึงกับจอ) และหน้าหยุดเลื่อนแล้ว
 * เป็นตำแหน่งที่ทั้งทางลัดและการสแนปพาไป
 */
function waitForPanelAtTop(page, id) {
  return waitUntil(
    page,
    `ส่วน ${id} เลื่อนมาชิดขอบบนของพื้นที่ที่มองเห็นแล้วหยุดนิ่ง`,
    (selector) =>
      new Promise((resolve) => {
        const STILL_FRAMES = 8;
        let lastTop = Number.NaN;
        let stillFrames = 0;
        const tick = () => {
          const header = document.querySelector('.app-header');
          const visibleTop = getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().bottom : 0;
          const top = document.querySelector(selector)?.getBoundingClientRect().top ?? Number.NaN;
          const isAtTop = Math.abs(top - visibleTop) <= 1;
          stillFrames = isAtTop && top === lastTop ? stillFrames + 1 : 0;
          lastTop = top;
          if (stillFrames >= STILL_FRAMES) resolve(true);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
    HOME.panel(id),
  );
}

/**
 * กดทางลัดไปส่วน id แล้วคืนจำนวนตำแหน่งการเลื่อนที่ไม่ซ้ำกันซึ่งหน้าผ่าน นับตั้งแต่จังหวะที่หน้าได้รับการกดจนถึงที่หมาย (จดทุกเฟรม)
 * เริ่มนับที่เหตุการณ์ click เพราะตัวช่วย click เลื่อนลิงก์มาไว้กลางจอก่อนกด การเลื่อนนั้นไม่ใช่การเลื่อนของทางลัด
 * กระโดดทันทีได้ 2 ตำแหน่ง (ต้นทางกับที่หมาย) เลื่อนแบบนุ่มนวลได้หลายสิบตำแหน่ง
 */
async function countJumpScrollPositions(page, id) {
  await page.evaluate(() => {
    const trace = { positions: new Set(), frame: 0 };
    const tick = () => {
      trace.positions.add(Math.round(window.scrollY));
      trace.frame = requestAnimationFrame(tick);
    };
    // ตัวรับที่ document ในช่วง capture ทำงานก่อนตัวรับของ React ตำแหน่งแรกที่จดจึงเป็นต้นทาง
    document.addEventListener('click', tick, { capture: true, once: true });
    window.uiTestScrollTrace = trace;
  });
  let count = 0;
  try {
    await click(page, HOME.jumpLink(id));
    await waitForPanelAtTop(page, id);
  } finally {
    count = await page.evaluate(() => {
      const trace = window.uiTestScrollTrace;
      cancelAnimationFrame(trace.frame);
      delete window.uiTestScrollTrace;
      return trace.positions.size;
    });
  }
  return count;
}

function pause(page, milliseconds) {
  return page.evaluate((duration) => new Promise((resolve) => setTimeout(resolve, duration)), milliseconds);
}

function scrollToTop(page) {
  return page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
}

/** ผู้มาใหม่: หน้าแรกบอกว่าร้านมีอะไร อยู่ที่ไหน แล้วพาไปหน้าจอง */
async function visitorSeesLandingPage(run) {
  const { page } = run;
  const siteUrl = `${run.baseUrl}?demoNow=${SCENARIO.demoNow}`;

  await run.check('หน้าแรก: เปิดเว็บโดยไม่ระบุหน้าได้หน้าแรก ภาพแรกโหลดทันที และเมนูบอกว่าอยู่หน้าแรก', async () => {
    await page.goto(siteUrl, { waitUntil: 'domcontentloaded' });
    await waitForText(page, 'จองเองได้', '#home-title');
    await waitUntil(
      page,
      'ภาพแรกของหน้าโหลดเสร็จ',
      (hero) => {
        const image = document.querySelector(`${hero} img`);
        return image !== null && image.complete && image.naturalWidth > 0;
      },
      HOME.hero,
    );
    const state = await page.evaluate((hero) => {
      const image = document.querySelector(`${hero} img`);
      const homeTab = document.querySelector('a.app-nav__link[href="#home"]');
      return {
        tabTitle: document.title,
        loading: image.loading,
        priority: image.getAttribute('fetchpriority'),
        brandCurrent: document.querySelector('.brand').getAttribute('aria-current'),
        isTabBar: getComputedStyle(document.querySelector('.app-nav')).position === 'fixed',
        isHomeTabShown: homeTab.getBoundingClientRect().width > 0,
        homeTabCurrent: homeTab.getAttribute('aria-current'),
      };
    }, HOME.hero);
    assert(state.tabTitle.includes('SPACEBAR'), `ชื่อแท็บคือ "${state.tabTitle}"`);
    assert(state.loading === 'eager' && state.priority === 'high', 'ภาพแรกของหน้าไม่ได้ตั้งให้โหลดทันที');
    assert(state.brandCurrent === 'page', 'ชื่อร้านไม่ได้บอกว่าอยู่หน้าแรก');
    assert(state.homeTabCurrent === 'page', 'เมนูหน้าแรกไม่ได้บอกว่าเป็นหน้าปัจจุบัน');
    assert(state.isHomeTabShown === state.isTabBar, 'เมนูหน้าแรกต้องแสดงเฉพาะเมื่อเมนูเป็นแถบล่าง (จอกว้างใช้ชื่อร้านแทน)');
    await run.capture('home');
  });

  await run.check('หน้าแรก: ภาพเคลื่อนไหวเริ่มตามการตั้งค่าของระบบ ปุ่มในส่วนแรกหยุดและเล่นได้ และจำค่าที่เลือกไว้', async () => {
    // ชุดทดสอบตั้งให้เบราว์เซอร์รายงานว่าผู้ใช้ไม่ได้ขอลดการเคลื่อนไหว (ui-smoke.mjs): หน้าเริ่มแบบเคลื่อนไหว
    await waitForLandingMotion(page, 'on');

    // ผู้ที่ตั้งระบบให้ลดการเคลื่อนไหว: หน้าเริ่มแบบนิ่ง แต่กดเล่นเองได้ และภาพเคลื่อนไหวเล่นด้วยความเร็วจริง
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    try {
      await openFresh(page, siteUrl);
      await waitForLandingMotion(page, 'off');
      await clickButton(page, 'เล่นภาพเคลื่อนไหว', HOME.hero);
      await waitForLandingMotion(page, 'on');
      const backgroundSeconds = await page.$eval(`${HOME.hero} img`, (image) =>
        Number.parseFloat(getComputedStyle(image).animationDuration),
      );
      assert(backgroundSeconds >= 1, `ภาพพื้นหลังเล่นจบใน ${backgroundSeconds} วินาที เหมือนยังถูกตัดการเคลื่อนไหวอยู่`);
    } finally {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    }

    // กดหยุด: ไม่มีอะไรเคลื่อนไหว และโหลดหน้าใหม่แล้วยังนิ่ง แม้ระบบไม่ได้ขอลดการเคลื่อนไหว
    await clickButton(page, 'หยุดภาพเคลื่อนไหว', HOME.hero);
    await waitForLandingMotion(page, 'off');
    await openFresh(page, siteUrl);
    await waitForLandingMotion(page, 'off');
    await clickButton(page, 'เล่นภาพเคลื่อนไหว', HOME.hero);
    await waitForLandingMotion(page, 'on');
  });

  await run.check('หน้าแรก: ข้อความบนภาพพื้นหลังอ่านได้ทั้งส่วนแรกและแถบปิดท้าย วัดจากภาพหน้าจอจริง ทั้งกับภาพจริงและเมื่อภาพข้างหลังขาวล้วน', async () => {
    const lowest = [];
    for (const { label, selector } of PHOTO_BACKDROP_SECTIONS) {
      // ภาพจริง: วัดที่จุดเริ่มต้นของภาพเคลื่อนไหว ตรงกับที่เห็นในภาพหน้าจอ
      // ภาพขาวล้วน: กรณีที่อ่านยากที่สุด จึงวัดในจังหวะที่แสงรอบปุ่มจองสว่างที่สุดด้วย
      const backdrops = [
        { name: 'ภาพจริง', texts: await measureTextContrast(page, selector) },
        {
          name: 'ภาพขาวล้วน',
          texts: await measureTextContrast(page, selector, { whiteBackdrop: true, motionProgress: HALO_PEAK }),
        },
      ];
      for (const { name, texts } of backdrops) {
        assert(texts.length > 0, `ไม่พบข้อความใน${label}`);
        const [worst] = texts;
        assert(
          worst.ratio >= MIN_TEXT_CONTRAST,
          `${label}บน${name}: "${worst.text}" ได้ ${worst.ratio.toFixed(2)}:1 (ตัวอักษร ${worst.color} บนพื้น ${worst.background})`,
        );
        lowest.push(`${label}บน${name} ${formatRatio(worst.ratio)}`);
      }
    }
    // การวัดเลื่อนแถบปิดท้ายมาไว้กลางจอแล้ว เก็บภาพไว้เป็นหลักฐานก่อนกลับไปต้นหน้า
    await run.capture('home-closing');
    await scrollToTop(page);
    return `ต่ำสุดที่วัดได้: ${lowest.join(' · ')}`;
  });

  await run.check('หน้าแรก: ข้อความบนแผ่นกระจกอ่านได้ในกรณีแย่ที่สุด วัดจากภาพหน้าจอจริง: กระจกฝ้าเมื่อพื้นหลังแสงสีสว่างที่สุด และแถบกระจกรมควันเมื่อข้างหลังขาวล้วน', async () => {
    const peakColor = await page.$eval(HOME.flow, (flow) =>
      getComputedStyle(flow).getPropertyValue('--landing-backdrop-peak').trim(),
    );
    assert(/^#[0-9a-f]{6}$/i.test(peakColor), `สีที่สว่างที่สุดของพื้นหลังแสงสีคือ "${peakColor}"`);

    const lowest = [];
    const measure = async (label, selector, options) => {
      const texts = await measureTextContrast(page, selector, { motionProgress: HALO_PEAK, ...options });
      assert(texts.length > 0, `ไม่พบข้อความใน${label}`);
      const [worst] = texts;
      assert(
        worst.ratio >= MIN_TEXT_CONTRAST,
        `${label}: "${worst.text}" ได้ ${worst.ratio.toFixed(2)}:1 (ตัวอักษร ${worst.color} บนพื้น ${worst.background})`,
      );
      lowest.push(`${label} ${formatRatio(worst.ratio)}`);
    };

    for (const { label, selector } of AURORA_SURFACES) {
      // ป้ายบนแผนที่มีเฉพาะจอที่ใช้เมาส์ (ดู ShopMap.tsx) จอสัมผัสจึงข้ามไป
      const isShown = await page.$eval(selector, (element) => element.getBoundingClientRect().width > 0);
      if (isShown) await measure(label, selector, { extraCss: WORST_BACKDROP.aurora(peakColor) });
    }

    // แถบทางลัดและแถบของแอปตรึงอยู่กับจอ: ไปที่ส่วนห้องก่อน แถบทางลัดจึงลอยอยู่ในที่ของมันและเน้นลิงก์ของส่วนห้อง
    await click(page, HOME.jumpLink('rooms'));
    await waitForSectionShown(page, 'rooms');
    await waitForSelector(page, HOME.currentJumpLink('rooms'));
    await measure('แถบทางลัด', HOME.dock, { extraCss: WORST_BACKDROP.dock, keepScroll: true });
    const isTabBar = await page.$eval('.app-nav', (nav) => getComputedStyle(nav).position === 'fixed');
    await measure(isTabBar ? 'แถบเมนูล่าง' : 'แถบบน', isTabBar ? '.app-nav' : '.app-header', {
      extraCss: WORST_BACKDROP.appBars,
      keepScroll: true,
    });
    await scrollToTop(page);
    return `ต่ำสุดที่วัดได้: ${lowest.join(' · ')}`;
  });

  await run.check('หน้าแรก: แสดงห้องครบทุกห้องพร้อมความจุและราคา ทุกภาพโหลดได้ มีคำอธิบายภาพ และมีป้าย "ภาพประกอบ"', async () => {
    const cards = await page.$$eval(`${HOME.rooms} article`, (articles) =>
      articles.map((article) => ({ text: article.innerText, hasPhoto: article.querySelector('img') !== null })),
    );
    assert(cards.length === HOME.roomCount, `มีการ์ดห้อง ${cards.length} ใบ ควรมี ${HOME.roomCount}`);
    for (const card of cards) {
      const isComplete = card.hasPhoto && /\d+ คน/.test(card.text) && /฿[\d,]+ \/ ชม\./.test(card.text);
      assert(isComplete, `การ์ดห้องข้อมูลไม่ครบ: ${card.text.replaceAll('\n', ' ').slice(0, 50)}`);
    }

    // ภาพที่อยู่นอกจอโหลดเมื่อเลื่อนมาใกล้ จึงเลื่อนผ่านทั้งหน้าก่อนตรวจว่าโหลดได้ครบ
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let top = 0; top < document.documentElement.scrollHeight; top += step) {
        window.scrollTo({ top, behavior: 'instant' });
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    });
    await waitUntil(page, 'ภาพทุกภาพของหน้าแรกโหลดเสร็จ', () =>
      [...document.querySelectorAll('main img')].every((image) => image.complete && image.naturalWidth > 0),
    );
    const photos = await page.$$eval('main figure.landing-photo', (figures) =>
      figures.map((figure) => {
        const image = figure.querySelector('img');
        const source = new URL(image.currentSrc);
        return {
          file: source.pathname.split('/').pop(),
          alt: image.alt.trim(),
          isOwnFile: source.origin === location.origin && source.pathname.endsWith('.webp'),
          tag: figure.querySelector('figcaption')?.innerText.trim() ?? '',
          loading: image.loading,
        };
      }),
    );
    assert(photos.length === HOME.photoCount, `มีภาพ ${photos.length} ภาพ ควรมี ${HOME.photoCount}`);
    const flawed = photos.filter((photo) => photo.alt.length < 20 || !photo.isOwnFile || photo.tag !== 'ภาพประกอบ');
    assert(flawed.length === 0, `ภาพที่ไม่ครบเงื่อนไข: ${flawed.map((photo) => photo.file).join(', ')}`);
    const eagerCount = photos.filter((photo) => photo.loading === 'eager').length;
    assert(eagerCount === 1, `มีภาพที่โหลดทันที ${eagerCount} ภาพ ควรมีเฉพาะภาพแรกของหน้า`);

    await click(page, HOME.jumpLink('rooms'));
    await waitForSectionShown(page, 'rooms');
    await waitForPanelAtTop(page, 'rooms');
    await waitForSelector(page, HOME.currentJumpLink('rooms'));
    const currentLinks = await page.$$eval('a.landing-jump[aria-current]', (links) => links.length);
    assert(currentLinks === 1, `แถบทางลัดเน้นลิงก์ ${currentLinks} ลิงก์ ควรเน้นเฉพาะส่วนที่อยู่ตอนนี้`);
    await run.capture('home-rooms');
  });

  await run.check('หน้าแรก: ทางลัดพาไปส่วนที่ตั้ง หัวข้อได้โฟกัสและไม่ถูกเมนูหรือแถบทางลัดบัง แผนที่ Google อยู่ในกรอบที่จำกัดสิทธิ์ และลิงก์นำทางเปิดแท็บใหม่', async () => {
    await click(page, HOME.jumpLink('location'));
    await waitForSectionShown(page, 'location');
    await waitForPanelAtTop(page, 'location');
    await waitForSelector(page, HOME.currentJumpLink('location'));
    assert(new URL(page.url()).hash === '#home/location', `ที่อยู่ของหน้าคือ ${new URL(page.url()).hash}`);
    const heading = await page.$eval(
      HOME.title('location'),
      (title, dockSelector) => {
        const box = title.getBoundingClientRect();
        const header = document.querySelector('.app-header');
        const nav = document.querySelector('.app-nav');
        const dock = document.querySelector(dockSelector).getBoundingClientRect();
        const stickyBottom = getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().bottom : 0;
        const fixedTop = getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : window.innerHeight;
        return {
          isClear: box.top >= Math.max(stickyBottom, dock.bottom) && box.bottom <= fixedTop,
          top: Math.round(box.top),
          dockBottom: Math.round(dock.bottom),
        };
      },
      HOME.dock,
    );
    assert(
      heading.isClear,
      `หัวข้อของส่วนที่ตั้งถูกเมนูหรือแถบทางลัดบัง (ขอบบนอยู่ที่ ${heading.top}px ขอบล่างของแถบทางลัดอยู่ที่ ${heading.dockBottom}px)`,
    );
    await waitForText(page, 'ข้อมูลตัวอย่าง', HOME.location);

    // แผนที่: ข้อความระหว่างรอหายไปเมื่อกรอบโหลดเสร็จ (ชุดทดสอบตอบคำขอของกรอบด้วยหน้าแทน ดู ui-smoke.mjs)
    await waitForGone(page, '.landing-map__placeholder');
    const frame = await page.$eval('.landing-map iframe', (map) => ({
      title: map.title,
      src: map.src,
      loading: map.loading,
      referrerPolicy: map.referrerPolicy,
      sandbox: (map.getAttribute('sandbox') ?? '').split(/\s+/),
    }));
    const mapUrl = new URL(frame.src);
    assert(frame.title.includes('แผนที่'), 'กรอบแผนที่ไม่มีชื่อให้โปรแกรมอ่านหน้าจอ');
    assert(
      mapUrl.origin === 'https://www.google.com' && mapUrl.pathname === '/maps' && mapUrl.searchParams.get('output') === 'embed',
      `ที่อยู่ของแผนที่คือ ${frame.src}`,
    );
    assert(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(mapUrl.searchParams.get('q') ?? ''), 'แผนที่ไม่ได้ระบุพิกัดของร้าน');
    assert(frame.loading === 'lazy', 'แผนที่ไม่ได้ตั้งให้โหลดเมื่อเลื่อนมาใกล้');
    assert(frame.referrerPolicy === 'no-referrer', 'กรอบแผนที่ส่งที่อยู่ของหน้านี้ให้เว็บอื่น');
    assert(
      frame.sandbox.includes('allow-scripts') && !frame.sandbox.some((token) => token.startsWith('allow-top-navigation')),
      `สิทธิ์ของกรอบแผนที่คือ "${frame.sandbox.join(' ')}"`,
    );
    assert(run.mapRequests.includes(frame.src), 'เบราว์เซอร์ไม่ได้ขอโหลดแผนที่ (ตรวจว่า CSP ของเว็บอนุญาต frame-src ของ Google)');

    const links = await page.$$eval(`${HOME.location} a[target="_blank"]`, (anchors) =>
      anchors.map((anchor) => ({ text: anchor.textContent, href: anchor.href, rel: anchor.rel })),
    );
    assert(links.length === 2, `ส่วนที่ตั้งมีลิงก์ออกนอกเว็บ ${links.length} ลิงก์ ควรมี 2`);
    for (const link of links) {
      assert(link.href.startsWith('https://www.google.com/maps/'), `ลิงก์ "${link.text}" ไปที่ ${link.href}`);
      assert(link.rel.includes('noopener'), `ลิงก์ "${link.text}" ไม่มี rel="noopener"`);
      assert(link.text.includes('เปิดในแท็บใหม่'), `ลิงก์ "${link.text}" ไม่ได้บอกว่าเปิดในแท็บใหม่`);
    }
    // เก็บภาพตอนที่หน้ายังอยู่ที่ขอบบนของส่วน ก่อนที่การกดแผ่นกันล้อเมาส์ด้านล่างจะเลื่อนแผนที่มากลางจอ
    await run.capture('home-location');

    // แผ่นกันล้อเมาส์บนแผนที่: มีเฉพาะจอที่ใช้เมาส์ คลิกหนึ่งครั้งแล้วแผนที่ใช้ได้ และแผ่นกลับมาเมื่อเมาส์ออกจากแผนที่
    const guard = await page.$eval(HOME.mapGuard, (element) => ({
      isShown: getComputedStyle(element).display !== 'none',
      usesMouse: matchMedia('(hover: hover) and (pointer: fine)').matches,
    }));
    assert(guard.isShown === guard.usesMouse, `แผ่นกันล้อเมาส์บนแผนที่${guard.isShown ? 'แสดง' : 'ไม่แสดง'} ทั้งที่จอนี้${guard.usesMouse ? 'ใช้เมาส์' : 'ไม่ใช้เมาส์'}`);
    if (guard.usesMouse) {
      await click(page, HOME.mapGuard);
      await waitForGone(page, HOME.mapGuard);
      await waitForFocus(page, 'กรอบแผนที่', () => document.activeElement?.tagName === 'IFRAME');
      await page.mouse.move(0, 0);
      await waitForSelector(page, HOME.mapGuard);
    }
  });

  await run.check('หน้าแรก: ทางลัดเลื่อนแบบนุ่มนวลแม้ระบบปิดภาพเคลื่อนไหว (ผู้ใช้กดเล่นเอง) การสแนปทีละส่วนทำงานตามชนิดของจอ และเมื่อหยุดภาพเคลื่อนไหว หน้ากระโดดทันทีและเลื่อนอิสระ', async () => {
    const usesTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    const notes = [];
    // ระบบขอให้ลดการเคลื่อนไหว แต่ผู้ใช้คนนี้กดเล่นไว้ในขั้นก่อนหน้า ค่าที่ผู้ใช้เลือกเองชนะการตั้งค่าของระบบ
    // เบราว์เซอร์ปิดการเลื่อนแบบนุ่มนวลของตัวเองในสภาพนี้ หน้าจึงต้องเลื่อนเองทีละเฟรม
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    try {
      await openFresh(page, siteUrl);
      await waitForLandingMotion(page, 'on');
      const glidePositions = await countJumpScrollPositions(page, 'how');
      assert(
        glidePositions >= MIN_GLIDE_POSITIONS,
        `ทางลัดพาไปส่วนขั้นตอนโดยผ่าน ${glidePositions} ตำแหน่ง เหมือนกระโดดไปทันที ไม่ได้เลื่อนแบบนุ่มนวล`,
      );
      await waitForFocus(page, 'หัวข้อของส่วนขั้นตอน', (selector) => document.activeElement?.matches(selector), HOME.title('how'));
      notes.push(`ทางลัดเลื่อนผ่าน ${glidePositions} ตำแหน่ง`);
      await run.capture('home-how');

      const snap = await page.evaluate(() => ({
        marker: document.documentElement.dataset.landingSnap ?? '',
        type: getComputedStyle(document.documentElement).scrollSnapType,
        panelAligns: [...document.querySelectorAll('.landing-panel, .landing-closing')].map(
          (panel) => getComputedStyle(panel).scrollSnapAlign,
        ),
        heroAlign: getComputedStyle(document.querySelector('.landing-hero')).scrollSnapAlign,
      }));
      assert(snap.marker === 'on', 'หน้าแรกเปิดภาพเคลื่อนไหวอยู่ แต่ไม่ได้เปิดการสแนป');

      if (usesTouch) {
        // จอสัมผัส: เบราว์เซอร์สแนปเองด้วย CSS Scroll Snap แบบ proximity ส่วนที่ยาวกว่าจอจึงยังเลื่อนอ่านข้างในได้
        assert(snap.type.startsWith('y') && !snap.type.includes('mandatory'), `scroll-snap-type ของหน้าคือ "${snap.type}" ควรเป็นแนวตั้งแบบ proximity`);
        assert(
          snap.panelAligns.length === 5 && snap.panelAligns.every((align) => align.startsWith('start')),
          `จุดสแนปของส่วนต่าง ๆ คือ ${snap.panelAligns.join(', ')}`,
        );
        assert(snap.heroAlign === 'none', 'ส่วนแรกไม่ควรเป็นจุดสแนป (แถบบนของมือถือจะถูกเลื่อนพ้นจอทุกครั้งที่กลับขึ้นมา)');
        notes.push('จอสัมผัสใช้ CSS Scroll Snap แบบ proximity');
      } else {
        // จอที่ใช้เมาส์: เบราว์เซอร์ไม่สแนปเอง หน้าพาไปจุดหยุดถัดไปเมื่อหมุนล้อหนึ่งครั้งหรือกดปุ่มเลื่อนทีละจอ
        assert(snap.type === 'none', `จอที่ใช้เมาส์ไม่ควรเปิด CSS Scroll Snap (ได้ "${snap.type}")`);
        await scrollToTop(page);
        await page.mouse.move(200, 420);
        await page.mouse.wheel({ deltaY: 100 });
        await waitForPanelAtTop(page, 'rooms');
        await pause(page, WHEEL_LOCK_MS);

        // หมุนสองครั้งติดกัน: ครั้งที่สองมาถึงระหว่างที่หน้ายังเลื่อนอยู่ จึงนับเป็นการเลื่อนครั้งเดียว ไม่ข้ามส่วน
        await page.mouse.wheel({ deltaY: 100 });
        await page.mouse.wheel({ deltaY: 100 });
        await waitForPanelAtTop(page, 'how');
        await pause(page, WHEEL_LOCK_MS + 400);
        await waitForPanelAtTop(page, 'how');

        await page.mouse.wheel({ deltaY: -100 });
        await waitForPanelAtTop(page, 'rooms');
        await pause(page, WHEEL_LOCK_MS);

        await page.keyboard.press('PageDown');
        await waitForPanelAtTop(page, 'how');
        await page.keyboard.press('End');
        await waitUntil(page, 'ปุ่ม End พาไปท้ายหน้า', () =>
          Math.abs(window.scrollY - (document.documentElement.scrollHeight - window.innerHeight)) <= 1,
        );
        await page.keyboard.press('Home');
        await waitUntil(page, 'ปุ่ม Home พากลับต้นหน้า', () => window.scrollY === 0);
        notes.push('ล้อเมาส์หนึ่งครั้ง = หนึ่งส่วน · หมุนซ้ำระหว่างเลื่อนไม่ข้ามส่วน · Page Down, End, Home ไปจุดหยุด');
      }

      // หยุดภาพเคลื่อนไหว: ไม่สแนป ทางลัดพาไปทันที และล้อเมาส์เลื่อนหน้าตามปกติของเบราว์เซอร์
      await scrollToTop(page);
      await clickButton(page, 'หยุดภาพเคลื่อนไหว', HOME.hero);
      await waitForLandingMotion(page, 'off');
      const still = await page.evaluate(() => ({
        marker: document.documentElement.dataset.landingSnap ?? '',
        type: getComputedStyle(document.documentElement).scrollSnapType,
      }));
      assert(still.marker === '' && still.type === 'none', `หยุดภาพเคลื่อนไหวแล้วการสแนปยังเปิดอยู่ (${still.marker || 'ไม่มี'}, ${still.type})`);
      const jumpPositions = await countJumpScrollPositions(page, 'gallery');
      assert(jumpPositions === 2, `หยุดภาพเคลื่อนไหวแล้ว ทางลัดเลื่อนผ่าน ${jumpPositions} ตำแหน่ง ควรมีแค่ต้นทางกับที่หมาย`);
      if (!usesTouch) {
        const before = await page.evaluate(() => window.scrollY);
        await page.mouse.move(200, 420);
        await page.mouse.wheel({ deltaY: 100 });
        await pause(page, 500);
        const moved = (await page.evaluate(() => window.scrollY)) - before;
        assert(moved > 0 && moved <= 200, `หยุดภาพเคลื่อนไหวแล้ว ล้อเมาส์หนึ่งร่องเลื่อนหน้าไป ${moved}px ควรเลื่อนตามปกติของเบราว์เซอร์ ไม่ใช่ไปทั้งส่วน`);
      }
      notes.push('หยุดภาพเคลื่อนไหวแล้วทางลัดไปถึงทันที');

      await scrollToTop(page);
      await clickButton(page, 'เล่นภาพเคลื่อนไหว', HOME.hero);
      await waitForLandingMotion(page, 'on');
    } finally {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    }
    return notes.join(' · ');
  });

  await run.check('หน้าแรก: เปิดลิงก์ตรงมาที่ส่วนย่อยได้ ย้อนกลับจากหน้าอื่นแล้วส่วนยังชิดขอบบน และชื่อร้านพากลับต้นหน้าแรก', async () => {
    await openFresh(page, `${siteUrl}#home/gallery`);
    await waitForSectionShown(page, 'gallery');
    await waitForPanelAtTop(page, 'gallery');
    await run.capture('home-gallery');

    // ไปหน้าอื่นแล้วกดย้อนกลับ บนเครื่องที่ระบบขอลดการเคลื่อนไหว: ส่วนต้องกลับมาชิดขอบบนเหมือนตอนเปิดตรง
    // (ระยะขอบของหน้าก่อนเคยค้างอยู่ชั่วครู่ในกรณีนี้ ตำแหน่งจึงคลาดไปเท่าระยะขอบนั้น)
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    try {
      await page.evaluate(() => {
        window.location.hash = '#rules';
      });
      // รอจนระยะขอบของหน้ากติกามีผลจริงก่อน: ถ้าย้อนกลับเร็วกว่านั้น ระยะขอบยังไม่ทันเปลี่ยน ข้อผิดพลาดนี้จึงไม่เกิดให้เห็น
      // (ผู้ใช้จริงอยู่หน้าอื่นนานกว่าหนึ่งเฟรมเสมอ)
      await waitUntil(
        page,
        'หน้ากติกาแสดงแทนหน้าแรก พร้อมระยะขอบของหน้า',
        () =>
          window.location.hash === '#rules' &&
          !document.querySelector('[data-landing-panel]') &&
          Number.parseFloat(getComputedStyle(document.querySelector('#main')).paddingTop) > 0,
      );
      await page.evaluate(() => window.history.back());
      await waitForSectionShown(page, 'gallery');
      await waitForPanelAtTop(page, 'gallery');
    } finally {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    }

    await click(page, '.brand');
    await waitUntil(page, 'หน้ากลับไปต้นหน้าแรก', () => window.scrollY === 0 && window.location.hash === '#home');
    await run.inspect('หน้าแรก');
  });

  await run.check('หน้าแรก: ปุ่มจองห้องประชุมพาไปหน้าจองที่มีรายการห้อง', async () => {
    await clickButton(page, 'จองห้องประชุม', HOME.hero);
    await waitForText(page, 'ว่าง ', '#results-heading');
    assert(new URL(page.url()).hash === '#book', `ปุ่มจองพาไปที่ ${new URL(page.url()).hash}`);
    await waitForFocus(page, 'เนื้อหาหลักของหน้าจอง', () => document.activeElement?.id === 'main');
  });
}

async function searchRooms(page, { date, startMinute, durationMinutes, attendees }) {
  await setDate(page, '#search-date', date);
  await page.select('#search-start', String(startMinute));
  await chooseChip(page, 'search-duration', durationMinutes);
  await replaceText(page, '#search-attendees', String(attendees));
}

function availabilityOf(page, roomId) {
  return page.$eval(`${roomCard(roomId)} .availability`, (element) => element.innerText.trim());
}

/** เข้าสู่ระบบจากฟอร์มของหน้าพนักงาน แล้วรอจนหน้าพนักงานแสดงชื่อผู้ทำรายการของบัญชีนั้น */
async function signIn(page, account) {
  await replaceText(page, '#staff-username', account.username);
  await replaceText(page, '#staff-password', account.password);
  await click(page, LOGIN_SUBMIT);
  await waitForText(page, account.name, '.staff-account');
}

/** ส่วนของหน้าพนักงานที่ยังอยู่บนจอ (ต้องว่างเมื่อยังไม่เข้าสู่ระบบ) */
function visibleStaffContent(page) {
  return page.evaluate(
    (selectors) => selectors.filter((selector) => document.querySelector(selector) !== null),
    STAFF_ONLY,
  );
}

/** เปิดเครื่องมือทดสอบท้ายหน้าแล้วติ๊กเหตุการณ์จำลองสำหรับคำขอถัดไป */
async function armDemoEvent(page, checkboxId) {
  if (!(await page.$eval('details.demo-tools', (details) => details.open))) {
    await click(page, 'details.demo-tools > summary');
  }
  await click(page, `#${checkboxId}`);
}

function waitForBookingRow(page, identifier, expectedText) {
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

function hasScheduleBlock(page, customerName) {
  return page.$$eval(
    '.schedule__block',
    (blocks, name) => blocks.some((block) => block.textContent.includes(name)),
    customerName,
  );
}

function focusedLabel(page) {
  return page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName);
}

function waitForScheduleBlockGone(page, customerName) {
  return waitUntil(
    page,
    `ตารางห้องไม่มีช่วงของ ${customerName}`,
    (name) =>
      [...document.querySelectorAll('.schedule__block')].every(
        (block) => !block.textContent.includes(name),
      ),
    customerName,
  );
}

async function customerBooksRoom(run) {
  const { page } = run;

  await run.check('เปิดหน้าจอง: เห็นสถานะกำลังโหลด แล้วได้รายการห้อง', async () => {
    // สถานะกำลังโหลดอยู่ราวครึ่งวินาที จึงเริ่มรอไปพร้อมกับการเปิดหน้า ไม่รอให้หน้าโหลดเสร็จก่อน:
    // script ที่ถูกเพิ่มท้ายหน้า (เช่น Web Analytics ที่ Cloudflare แทรกให้) เลื่อนจังหวะ "โหลดเสร็จ" ออกไปจนเลยช่วงนั้นได้
    // โหลดหน้าใหม่ทั้งหน้า: ข้อมูลการจองโหลดไปแล้วตอนเปิดหน้าแรก ถ้าเปลี่ยนหน้าในแอปเฉย ๆ จะไม่มีสถานะกำลังโหลดให้ตรวจ
    const opened = openFresh(page, `${run.baseUrl}?demoNow=${SCENARIO.demoNow}#book`);
    await Promise.all([waitForSelector(page, '.results[aria-busy="true"]'), opened]);
    await waitForText(page, 'ว่าง ', '#results-heading');
  });

  await run.check('คีย์บอร์ด: ปุ่มข้ามไปเนื้อหาหลักรับโฟกัสแรก มองเห็นได้ มีกรอบโฟกัส และพาไปที่เนื้อหา', async () => {
    await page.keyboard.press('Tab');
    await waitForFocus(page, 'ปุ่มข้ามไปเนื้อหาหลักที่แสดงบนจอ', () => {
      const element = document.activeElement;
      const box = element.getBoundingClientRect();
      return element.classList.contains('skip-link') && box.top >= 0 && box.height > 0;
    });
    const outlineStyle = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    assert(outlineStyle !== 'none', 'ปุ่มที่ได้โฟกัสไม่มีกรอบโฟกัส');
    await page.keyboard.press('Enter');
    await waitForFocus(page, 'เนื้อหาหลัก', () => document.activeElement?.id === 'main');
    assert(new URL(page.url()).hash === '#book', 'ปุ่มข้ามไปเนื้อหาหลักทำให้เปลี่ยนหน้า');
  });

  await run.check('ยังไม่มีการจอง: หน้าการจองของฉันบอกสถานะว่างและมีปุ่มไปจอง', async () => {
    await goTo(page, 'my-bookings');
    await waitForText(page, 'ยังไม่มีการจองในอุปกรณ์นี้', 'main');
    await waitForSelector(page, 'main a[href="#book"]');
    await run.inspect('การจองของฉัน (ยังไม่มีรายการ)');
    await goTo(page, 'book');
    await waitForText(page, 'ว่าง ', '#results-heading');
  });

  await run.check('วันปิดร้าน: ชิปวันจันทร์เลือกไม่ได้ และเลือกจากปฏิทินได้ข้อความแจ้ง', async () => {
    const isChipDisabled = await page.$eval(
      `input[name="search-date-chip"][value="${SCENARIO.closedDay}"]`,
      (input) => input.disabled,
    );
    assert(isChipDisabled, 'ชิปของวันปิดร้านยังเลือกได้');
    await setDate(page, '#search-date', SCENARIO.closedDay);
    await waitForText(page, 'ร้านปิดทุกวันจันทร์', '.search-panel');
    await waitForText(page, 'ยังค้นหาห้องไม่ได้', '#results-heading');
    await waitForSelector(page, '#search-date[aria-invalid="true"]');
  });

  await run.check('จองล่วงหน้าเกิน 30 วัน: แจ้งวันสุดท้ายที่จองได้', async () => {
    await setDate(page, '#search-date', SCENARIO.beyondHorizon);
    await waitForText(page, 'จองล่วงหน้าได้ไม่เกิน 30 วัน', '.search-panel');
  });

  await run.check('วันที่ผ่านมาแล้ว: แจ้งให้เลือกวันนี้หรือวันถัดไป', async () => {
    await setDate(page, '#search-date', SCENARIO.pastDay);
    await waitForText(page, 'วันที่นี้ผ่านมาแล้ว', '.search-panel');
  });

  let lastStartMinute = 0;
  await run.check('เวลาเริ่มและระยะเวลา: เลือกได้เฉพาะรอบ 30 นาทีในเวลาเปิดร้าน 1–4 ชม. และเวลาที่ผ่านแล้วของวันนี้ถูกปิด', async () => {
    await setDate(page, '#search-date', SCENARIO.today);
    const starts = await page.$$eval('#search-start option', (options) =>
      options.filter((option) => option.value !== '').map((option) => ({ minute: Number(option.value), disabled: option.disabled })),
    );
    lastStartMinute = starts[starts.length - 1].minute;
    assert(
      starts.every(({ minute }) => minute % 30 === 0 && minute >= 9 * 60 && minute < 20 * 60),
      'มีเวลาเริ่มที่ไม่ลงรอบ 30 นาทีหรืออยู่นอกเวลาเปิดร้าน',
    );
    assert(
      starts.every(({ minute, disabled }) => disabled === minute <= SCENARIO.nowMinute),
      'เวลาที่ผ่านแล้วของวันนี้ยังเลือกได้ หรือเวลาที่ยังไม่ถึงถูกปิด',
    );
    const durations = await page.$$eval('input[name="search-duration"]', (inputs) => inputs.map((input) => Number(input.value)));
    assert(
      durations.length > 0 && durations.every((minutes) => minutes >= 60 && minutes <= 240 && minutes % 30 === 0),
      'มีระยะเวลาที่ผิดกติกาให้เลือก',
    );
  });

  await run.check('เวลาสิ้นสุดเกินเวลาปิดร้าน: แจ้งใต้ช่องระยะเวลาพร้อมวิธีแก้', async () => {
    await searchRooms(page, { date: SCENARIO.tomorrow, startMinute: lastStartMinute, durationMinutes: 240, attendees: 2 });
    await waitForText(page, 'เกินเวลาปิดร้าน 20:00', '#search-duration-error');
    await waitForText(page, 'ยังค้นหาห้องไม่ได้', '#results-heading');
    await page.$eval('#search-duration-error', (element) => element.scrollIntoView({ block: 'center' }));
    await run.capture('book-validation');
    await run.inspect('หน้าจอง: ข้อมูลค้นหาผิดกติกา');
  });

  await run.check('เวลาชนและเวลาเตรียมห้อง: ห้องขึ้นไม่ว่างพร้อมเหตุผล และบอกเมื่อไม่มีห้องว่างเลย', async () => {
    await searchRooms(page, { date: SCENARIO.today, startMinute: MINUTE.fifteen, durationMinutes: 60, attendees: 2 });
    await waitForText(page, 'ว่าง 0 จาก 4 ห้อง', '#results-heading');
    await waitForText(page, 'ต้องเว้น 15 นาที', roomCard('tab'));
    await waitForText(page, 'มีการจองช่วง', roomCard('shift'));
    await waitForText(page, 'ไม่มีห้องว่างในช่วงเวลานี้', '.results');
  });

  await run.check('จำนวนคนเกินความจุ: ห้องเล็กขึ้นไม่ว่าง และเกินห้องใหญ่สุดมีข้อความแจ้ง', async () => {
    await searchRooms(page, { date: SCENARIO.tomorrow, startMinute: MINUTE.fourteen, durationMinutes: 60, attendees: 12 });
    await waitForText(page, 'รองรับ 4 คน', `${roomCard('tab')} .room-card__reason`);
    await replaceText(page, '#search-attendees', '20');
    await waitForText(page, 'ห้องที่ใหญ่ที่สุดรองรับ 16 คน', '.search-panel');
  });

  await run.check('ค้นหาห้อง: เห็นห้องว่างและไม่ว่าง ราคา มัดจำ และเวลาเริ่มอื่นที่แนะนำ', async () => {
    await searchRooms(page, { date: SCENARIO.tomorrow, startMinute: MINUTE.ten, durationMinutes: 120, attendees: 4 });
    await waitForText(page, 'ว่าง 2 จาก 4 ห้อง', '#results-heading');
    assert((await availabilityOf(page, 'shift')) === 'ว่าง', 'ห้อง Shift ควรว่าง');
    assert((await availabilityOf(page, 'tab')) === 'ไม่ว่าง', 'ห้อง Tab ควรไม่ว่าง');
    const price = await page.$eval(`${roomCard('shift')} .price`, (element) => element.innerText);
    assert(price.includes('฿') && price.includes('มัดจำ'), 'การ์ดห้องว่างไม่แสดงราคารวมหรือมัดจำ');
    await waitForSelector(page, `${roomCard('tab')} .alternatives .chip-button`);
    await run.capture('book-search', { fullPage: true });
    await run.inspect('หน้าจอง: ผลค้นหาห้อง');
  });

  await run.check('เลือกห้อง: ไปขั้นกรอกข้อมูล โฟกัสย้ายไปหัวข้อของขั้น และเห็นสรุปราคากับมัดจำ', async () => {
    await clickButton(page, 'เลือกห้อง Shift');
    await waitForFocus(page, 'หัวข้อขั้นกรอกข้อมูล', () => document.activeElement?.id === 'details-step-title');
    await waitForText(page, 'มัดจำ', '.details-layout');
  });

  await run.check('ส่งฟอร์มว่าง: สรุปข้อผิดพลาด ลิงก์พาไปช่องที่ผิด และช่องมี aria-invalid', async () => {
    await click(page, SUBMIT_REQUEST);
    await waitForText(page, 'แก้ไข 3 จุดก่อนส่งคำขอ', '.details-form');
    for (const id of ['booking-name', 'booking-phone', 'booking-terms']) {
      await waitForSelector(page, `#${id}[aria-invalid="true"]`);
    }
    await run.capture('details-errors', { fullPage: true });
    await run.inspect('หน้าจอง: ฟอร์มมีข้อผิดพลาด');
    await click(page, '.details-form .alert .link-button');
    await waitForFocus(page, 'ช่องชื่อผู้จอง', () => document.activeElement?.id === 'booking-name');
  });

  await run.check('เบอร์โทรผิดรูปแบบ: แจ้งรูปแบบที่ถูกใต้ช่อง', async () => {
    await replaceText(page, '#booking-phone', '12345');
    await page.keyboard.press('Tab');
    await waitForText(page, 'เบอร์โทรต้องขึ้นต้นด้วย 0', '.details-form');
  });

  await run.check('ส่งคำขอไม่สำเร็จ (เครือข่าย): เห็นสถานะกำลังส่ง ข้อความผิดพลาด และข้อมูลที่กรอกยังอยู่', async () => {
    await replaceText(page, '#booking-name', WEB_CUSTOMER.name);
    await replaceText(page, '#booking-phone', WEB_CUSTOMER.phone);
    await replaceText(page, '#booking-note', WEB_CUSTOMER.note);
    await click(page, '#booking-terms');
    await armDemoEvent(page, 'demo-fail');
    await click(page, SUBMIT_REQUEST);
    await waitForText(page, 'กำลังส่งคำขอ', SUBMIT_REQUEST);
    await waitForText(page, 'ส่งคำขอไม่สำเร็จ ข้อมูลที่กรอกยังอยู่ครบ', '.details-form');
    const keptName = await page.$eval('#booking-name', (input) => input.value);
    assert(keptName === WEB_CUSTOMER.name, 'ข้อมูลที่กรอกหายหลังส่งไม่สำเร็จ');
  });

  await run.check('มีลูกค้าอีกรายจองตัดหน้า: ระบบตรวจซ้ำตอนบันทึก ไม่ให้จองซ้อน และพากลับไปเลือกใหม่', async () => {
    await armDemoEvent(page, 'demo-race');
    await click(page, SUBMIT_REQUEST);
    await waitForText(page, 'ห้องนี้เพิ่งถูกจองไปแล้ว', '.details-form');
    await run.capture('details-conflict');
    await clickButton(page, 'เลือกเวลาหรือห้องใหม่', '.details-form');
    await waitForText(page, 'ว่าง 1 จาก 4 ห้อง', '#results-heading');
    assert((await availabilityOf(page, 'shift')) === 'ไม่ว่าง', 'ห้องที่ถูกจองตัดหน้ายังขึ้นว่าง');
  });

  await run.check('ส่งคำขอสำเร็จ: ได้รหัสการจอง สถานะรอยืนยัน และคำอธิบายขั้นถัดไป', async () => {
    await clickButton(page, 'เลือกห้อง Enter');
    await waitForSelector(page, '#booking-name');
    const keptName = await page.$eval('#booking-name', (input) => input.value);
    assert(keptName === WEB_CUSTOMER.name, 'ข้อมูลผู้จองหายเมื่อกลับไปเลือกห้องใหม่');
    if (!(await page.$eval('#booking-terms', (input) => input.checked))) await click(page, '#booking-terms');
    await click(page, SUBMIT_REQUEST);
    await waitForFocus(page, 'หัวข้อผลการจอง', () => document.activeElement?.id === 'result-step-title');
    run.bookingCode = await page.$eval('.status-card__code', (element) => element.innerText.trim());
    assert(/^SB-[A-Z0-9]{4}$/.test(run.bookingCode), `รหัสการจองผิดรูปแบบ: ${run.bookingCode}`);
    await waitForText(page, 'รอยืนยัน', '.status-card .badge');
    await waitForText(page, `ส่งคำขอจอง ${run.bookingCode} แล้ว`, '.toast');
    await run.capture('book-result-toast', { keepToast: true });
    await run.capture('book-result', { fullPage: true });
    await run.inspect('หน้าจอง: ผลการจอง');
  });

  await run.check('การจองของฉัน: เห็นรายการที่เพิ่งจอง และค้นหาด้วยรหัสกับเบอร์โทรได้', async () => {
    await click(page, '.result-actions a[href="#my-bookings"]');
    await waitForSelector(page, `.my-bookings__list ${statusCard(run.bookingCode)}`);
    await click(page, '.lookup-form button[type="submit"]');
    await waitForText(page, 'กรอกรหัสการจอง', '.lookup-form');
    await replaceText(page, '#lookup-code', 'SB-0000');
    await replaceText(page, '#lookup-phone', '0800000000');
    await click(page, '.lookup-form button[type="submit"]');
    await waitForText(page, 'ไม่พบการจองนี้', '.lookup-form');
    await replaceText(page, '#lookup-code', SEED.lookup.code);
    await replaceText(page, '#lookup-phone', SEED.lookup.phone);
    await click(page, '.lookup-form button[type="submit"]');
    await waitForSelector(page, statusCard(SEED.lookup.code));
  });
}

async function staffHandlesBookings(run) {
  const { page } = run;

  await run.check('หน้าพนักงานก่อนเข้าสู่ระบบ: เห็นเฉพาะฟอร์มเข้าสู่ระบบ ไม่เห็นคิวงาน รายการจอง หรือจำนวนงานในเมนู', async () => {
    await goTo(page, 'staff');
    await waitForSelector(page, '#staff-username');
    const leaked = await visibleStaffContent(page);
    assert(leaked.length === 0, `ยังไม่เข้าสู่ระบบแต่เห็น ${leaked.join(', ')}`);
    const title = await page.title();
    assert(title.includes('เข้าสู่ระบบพนักงาน'), `ชื่อแท็บเป็น "${title}"`);
    await run.capture('staff-login');
    await run.inspect('หน้าพนักงาน: ฟอร์มเข้าสู่ระบบ');
  });

  await run.check('เข้าสู่ระบบไม่สำเร็จ: ช่องว่างแจ้งใต้ช่อง รหัสผ่านผิดแจ้งโดยไม่บอกว่าผิดที่ช่องไหน ชื่อผู้ใช้ยังอยู่ และยังไม่เห็นข้อมูลของร้าน', async () => {
    await click(page, LOGIN_SUBMIT);
    await waitForText(page, 'กรอกชื่อผู้ใช้', '.staff-login');
    await waitForText(page, 'กรอกรหัสผ่าน', '.staff-login');
    await waitForFocus(page, 'ช่องชื่อผู้ใช้', () => document.activeElement?.id === 'staff-username');
    const markedInvalid = await page.$$eval('#staff-username, #staff-password', (inputs) =>
      inputs.every((input) => input.getAttribute('aria-invalid') === 'true'),
    );
    assert(markedInvalid, 'ช่องที่ว่างไม่ถูกระบุว่ากรอกไม่ครบ (aria-invalid)');

    // รหัสผ่านของบัญชีอื่นใช้กับชื่อผู้ใช้นี้ไม่ได้
    await replaceText(page, '#staff-username', ACCOUNTS.afternoon.username);
    await replaceText(page, '#staff-password', ACCOUNTS.owner.password);
    await click(page, LOGIN_SUBMIT);
    await waitForText(page, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', '.staff-login .alert');
    await waitForFocus(
      page,
      'ข้อความแจ้งว่าเข้าสู่ระบบไม่สำเร็จ',
      () => document.activeElement?.closest('.staff-login .alert') !== null,
    );
    const form = await page.evaluate(() => ({
      username: document.querySelector('#staff-username').value,
      passwordLength: document.querySelector('#staff-password').value.length,
    }));
    assert(form.username === ACCOUNTS.afternoon.username, `ชื่อผู้ใช้ที่กรอกไว้หายไป (เหลือ "${form.username}")`);
    assert(form.passwordLength === 0, 'รหัสผ่านที่ผิดยังค้างอยู่ในช่อง');
    const leaked = await visibleStaffContent(page);
    assert(leaked.length === 0, `เข้าสู่ระบบไม่สำเร็จแต่เห็น ${leaked.join(', ')}`);
    await run.capture('staff-login-error');
    await run.inspect('หน้าพนักงาน: เข้าสู่ระบบไม่สำเร็จ');
  });

  await run.check('เข้าสู่ระบบสำเร็จ: โฟกัสไปที่หัวข้อหน้าพนักงาน เห็นชื่อผู้ทำรายการ เมนูแสดงจำนวนงาน และโหลดหน้าใหม่แล้วยังเข้าสู่ระบบอยู่', async () => {
    await replaceText(page, '#staff-password', ACCOUNTS.afternoon.password);
    await click(page, LOGIN_SUBMIT);
    await waitForText(page, ACCOUNTS.afternoon.name, '.staff-account');
    await waitForFocus(page, 'หัวข้อหน้าพนักงาน', () => document.activeElement?.id === 'staff-title');
    await waitForText(page, `เข้าสู่ระบบแล้ว: ${ACCOUNTS.afternoon.name}`, '.toast');
    await waitForSelector(page, '.app-nav__count');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForText(page, ACCOUNTS.afternoon.name, '.staff-account');
  });

  await run.check('หน้าพนักงาน: เห็นคิวที่ต้องจัดการ สถานะห้องตอนนี้ ตารางห้อง และตารางรายการจอง', async () => {
    await goTo(page, 'staff');
    for (const selector of ['#queue-title', '#rooms-now-title', '.schedule', '.booking-table']) {
      await waitForSelector(page, selector);
    }
    await run.capture('staff', { fullPage: true });
    await run.inspect('หน้าพนักงาน');
  });

  await run.check('ตารางห้องรายวัน: เลื่อนในกรอบของตัวเอง หน้าไม่ล้นจอ เปิดมาเห็นเวลาปัจจุบัน และป้ายของช่วงที่เลยขอบยังอ่านได้', async () => {
    const schedule = await page.$eval('.schedule', (scroller) => {
      const frame = scroller.getBoundingClientRect();
      const nowLine = scroller.querySelector('.schedule__now')?.getBoundingClientRect();
      // คอลัมน์ชื่อห้องตรึงอยู่ทางซ้าย ช่วงจองที่เลื่อนเลยไปจะอยู่ใต้คอลัมน์นี้
      const roomColumnRight = scroller.querySelector('.schedule__room').getBoundingClientRect().right;
      const hiddenLabels = [...scroller.querySelectorAll('.schedule__block')]
        .filter((block) => {
          const box = block.getBoundingClientRect();
          const label = block.querySelector('.schedule__block-label').getBoundingClientRect();
          const visibleWidth = Math.min(box.right, frame.right) - Math.max(box.left, roomColumnRight);
          const hasRoomForLabel = visibleWidth >= label.width + 12;
          return hasRoomForLabel && label.left < roomColumnRight;
        })
        .map((block) => block.querySelector('.schedule__block-label').textContent);
      return {
        needsScroll: scroller.scrollWidth > scroller.clientWidth,
        overflowX: getComputedStyle(scroller).overflowX,
        isNowLineInView: Boolean(nowLine) && nowLine.left >= frame.left && nowLine.right <= frame.right,
        pageOverflowPx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        hiddenLabels,
      };
    });
    assert(schedule.pageOverflowPx <= 0, `หน้าล้นจอ ${schedule.pageOverflowPx}px`);
    assert(!schedule.needsScroll || schedule.overflowX === 'auto', 'ตารางห้องกว้างกว่ากรอบแต่เลื่อนไม่ได้');
    assert(schedule.isNowLineInView, 'เส้นเวลาปัจจุบันอยู่นอกส่วนที่มองเห็น');
    assert(
      schedule.hiddenLabels.length === 0,
      `ช่วงจองยังเห็นอยู่แต่ป้ายถูกเลื่อนออกนอกส่วนที่มองเห็น: ${schedule.hiddenLabels.join(', ')}`,
    );
  });

  await run.check('ยืนยันคำขอจากเว็บ: บันทึกว่ารับมัดจำ แล้วสถานะเป็นยืนยันแล้ว', async () => {
    await setDate(page, '#day-nav-date', SCENARIO.tomorrow);
    await clickButton(page, `ยืนยัน ${run.bookingCode}`, '.booking-table');
    await waitForSelector(page, `${DIALOG} #action-deposit`);
    await waitForFocus(page, 'ในหน้าต่างยืนยัน', () => document.querySelector('dialog[open]')?.contains(document.activeElement));
    await click(page, '#action-deposit');
    await run.capture('staff-confirm-dialog');
    await run.inspect('หน้าพนักงาน: หน้าต่างยืนยันการจอง');
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, `${run.bookingCode}: ยืนยันแล้ว`, '.toast');
    await waitForBookingRow(page, run.bookingCode, 'ยืนยันแล้ว');
    await waitForBookingRow(page, run.bookingCode, 'รับมัดจำแล้ว');
  });

  await run.check('เช็กอิน: เตือนว่ายังไม่ได้รับมัดจำ แล้วสถานะเป็นเช็กอินแล้ว', async () => {
    await clickButton(page, 'วันนี้', '.day-nav');
    await clickButton(page, `เช็กอิน ${SEED.checkIn}`, '.booking-table');
    await waitForText(page, 'ยังไม่ได้รับมัดจำ', DIALOG);
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, `${SEED.checkIn}: เช็กอินแล้ว`, '.toast');
    await waitForBookingRow(page, SEED.checkIn, 'เช็กอินแล้ว');
  });

  await run.check('ยกเลิก (ปฏิเสธคำขอ): ต้องระบุเหตุผล แล้วห้องกลับมาว่างในตารางห้อง', async () => {
    await clickButton(page, `ยกเลิก ${SEED.rejected.code}`, '.booking-table');
    await waitForSelector(page, `${DIALOG} #action-text`);
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, 'ระบุเหตุผลที่ยกเลิก', DIALOG);
    await waitForFocus(page, 'ช่องเหตุผลที่ยกเลิก', () => document.activeElement?.id === 'action-text');
    await page.keyboard.type('ห้องปิดซ่อมแอร์ช่วงเย็น แจ้งลูกค้าทาง LINE แล้ว');
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, `${SEED.rejected.code}: ยกเลิกแล้ว`, '.toast');
    await waitForBookingRow(page, SEED.rejected.code, 'ยกเลิกแล้ว');
    await waitForScheduleBlockGone(page, SEED.rejected.customer);
  });

  await run.check('ไม่มาตามนัดแบบกันห้องไว้: ห้องยังไม่ว่าง รายการขึ้นคิว และยังเช็กอินหรือปล่อยห้องได้', async () => {
    const { code, customer } = SEED.noShowInProgress;
    await clickButton(page, `ไม่มาตามนัด ${code}`, '.booking-table');
    await waitForSelector(page, `${DIALOG} input[name="release-room"]`);
    // การปล่อยห้องต้องเป็นการเลือกของพนักงาน ค่าเริ่มต้นจึงเป็น "ยังกันห้องไว้"
    const holdIsDefault = await page.$eval(`${DIALOG} input[name="release-room"]`, (input) => input.checked);
    assert(holdIsDefault, 'ค่าเริ่มต้นไม่ใช่ "ยังกันห้องไว้"');
    await run.capture('staff-no-show-dialog');
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, `${code}: บันทึกไม่มาตามนัดแล้ว`, '.toast');
    await waitForBookingRow(page, code, 'ยังกันห้องไว้');
    assert(await hasScheduleBlock(page, customer), 'ห้องถูกปล่อยทั้งที่เลือกกันห้องไว้');
    for (const name of [`เช็กอิน ${code}`, `ปล่อยห้อง ${code}`]) {
      await waitForSelector(page, `.booking-table button[aria-label="${name}"]`);
    }
    await waitForText(page, 'ยังกันห้องไว้ถึง 15:00', '.queue');
    // ปุ่ม "ไม่มาตามนัด" หายไปหลังบันทึก โฟกัสต้องอยู่ที่แถวเดิม ไม่กระโดดไปต้นหน้า
    await waitForFocus(
      page,
      `ปุ่ม "รายละเอียด ${code}" ของแถวเดิม`,
      (label) =>
        document.activeElement?.getAttribute('aria-label') === label &&
        document.activeElement.closest('.booking-table') !== null,
      `รายละเอียด ${code}`,
    );
  });

  await run.check('ปล่อยห้องที่กันไว้ภายหลัง: ช่วงเวลานั้นกลับมาว่าง และรายการออกจากคิว', async () => {
    const { code, customer } = SEED.noShowInProgress;
    await clickButton(page, `ปล่อยห้อง ${code}`, '.booking-table');
    await waitForText(page, 'ห้องจะกลับมาว่างถึง 15:00', DIALOG);
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, `${code}: ปล่อยห้องแล้ว`, '.toast');
    await waitForBookingRow(page, code, 'ปล่อยห้องแล้ว');
    await waitForScheduleBlockGone(page, customer);
    await waitUntil(
      page,
      `${code} ออกจากคิวที่ต้องจัดการ`,
      (bookingCode) => !document.querySelector('.queue').textContent.includes(bookingCode),
      code,
    );
  });

  await run.check('ไม่มาตามนัด (เลยเวลาจองแล้ว): บันทึกจากคิวที่ต้องจัดการ แล้วรายการออกจากคิว', async () => {
    const showAllQueue = '.queue button[aria-expanded="false"]';
    if (await page.$(showAllQueue)) await click(page, showAllQueue);
    await clickButton(page, `ไม่มาตามนัด ${SEED.noShowOverdue}`, '.queue');
    await waitForSelector(page, `${DIALOG} #action-text`);
    assert((await page.$(`${DIALOG} input[name="release-room"]`)) === null, 'ยังถามเรื่องปล่อยห้องทั้งที่หมดเวลาจองแล้ว');
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, `${SEED.noShowOverdue}: บันทึกไม่มาตามนัดแล้ว`, '.toast');
    await waitUntil(
      page,
      `${SEED.noShowOverdue} ออกจากคิวที่ต้องจัดการ`,
      (code) => !document.querySelector('.queue').innerText.includes(code),
      SEED.noShowOverdue,
    );
  });

  await run.check('บันทึกการจองที่ลูกค้าแจ้งทาง LINE: ห้องที่ไม่ว่างเลือกไม่ได้ และบันทึกสำเร็จ', async () => {
    await clickButton(page, 'บันทึกการจองใหม่', '.staff-head');
    await waitForSelector(page, `${DIALOG} #create-date`);
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, 'จุดก่อนบันทึก', DIALOG);
    await setDate(page, '#create-date', SCENARIO.tomorrow);
    await page.select('#create-start', String(MINUTE.fourteen));
    await page.select('#create-duration', '60');
    await replaceText(page, '#create-attendees', '3');
    await waitForSelector(page, `${DIALOG} .room-options`);
    // พรุ่งนี้ห้อง Shift มีจอง 13:00–14:30 และต้องเว้นเวลาเตรียมห้อง จึงเริ่ม 14:00 ไม่ได้
    const isShiftDisabled = await page.$$eval(`${DIALOG} label.room-option`, (labels) =>
      labels.find((label) => label.innerText.includes('Shift')).querySelector('input').disabled,
    );
    assert(isShiftDisabled, 'ห้องที่ไม่ว่างยังเลือกได้ในหน้าต่างของพนักงาน');
    await click(page, `${DIALOG} label.room-option:has(input:not(:disabled))`);
    await replaceText(page, '#create-name', LINE_CUSTOMER.name);
    await replaceText(page, '#create-phone', LINE_CUSTOMER.phone);
    await replaceText(page, '#create-line', LINE_CUSTOMER.lineName);
    await run.capture('staff-create-dialog');
    await run.inspect('หน้าพนักงาน: หน้าต่างบันทึกการจองใหม่');
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, 'บันทึกการจอง SB-', '.toast');
    await waitForGone(page, DIALOG);
    await waitForBookingRow(page, LINE_CUSTOMER.name, 'ยืนยันแล้ว');
  });

  await run.check('รายละเอียดรายการ: เห็นประวัติว่าใครทำอะไรเมื่อไร และปิดแล้วโฟกัสกลับไปที่ปุ่มเดิม', async () => {
    const openDetail = `รายละเอียด ${SEED.checkIn}`;
    await clickButton(page, 'วันนี้', '.day-nav');
    await clickButton(page, openDetail, '.booking-table');
    await waitForSelector(page, `${DIALOG} #history-title`);
    const events = await page.$$eval(`${DIALOG} .history__item`, (items) => items.map((item) => item.innerText));
    assert(events.length >= 3, `ประวัติมี ${events.length} รายการ ควรมีอย่างน้อย 3`);
    assert(events.some((text) => text.includes('ลูกค้าเช็กอิน')), 'ประวัติไม่มีรายการเช็กอิน');
    await run.capture('staff-detail-dialog');
    await run.inspect('หน้าพนักงาน: หน้าต่างรายละเอียด');
    await page.keyboard.press('Escape');
    await waitForGone(page, DIALOG);
    await waitForFocus(
      page,
      `ปุ่ม "${openDetail}"`,
      (label) => document.activeElement?.getAttribute('aria-label') === label,
      openDetail,
    );
  });

  await run.check('หน้าต่างต่อกัน (รายละเอียด → ยกเลิก): ปิดแล้วโฟกัสกลับไปที่ปุ่มที่เปิดหน้าต่างแรก', async () => {
    const openDetail = `รายละเอียด ${run.bookingCode}`;
    await setDate(page, '#day-nav-date', SCENARIO.tomorrow);
    await clickButton(page, openDetail, '.booking-table');
    await clickButton(page, 'ยกเลิก', `${DIALOG} .detail-dialog__actions`);
    await waitForText(page, 'ยกเลิกการจอง', `${DIALOG} .modal__title`);
    await clickButton(page, 'ไม่ยกเลิก', DIALOG);
    await waitForGone(page, DIALOG);
    await waitForFocus(
      page,
      `ปุ่ม "${openDetail}"`,
      (label) => document.activeElement?.getAttribute('aria-label') === label,
      openDetail,
    ).catch(async (error) => {
      throw new Error(`${error.message} (โฟกัสอยู่ที่ ${await focusedLabel(page)})`);
    });
  });

  await run.check('ไม่แน่ใจ ส่งให้เจ้าของร้านตัดสิน: แจ้งผลในหน้าต่างเดิม โฟกัสไม่หลุด และรายการขึ้นคิว', async () => {
    await clickButton(page, `รายละเอียด ${run.bookingCode}`, '.booking-table');
    await replaceText(page, '#owner-note', 'ลูกค้าขอเลื่อนจ่ายมัดจำเป็นวันใช้ห้อง');
    await click(page, `${DIALOG} .owner-form button[type="submit"]`);
    await waitForText(page, 'ส่งให้เจ้าของร้านแล้ว', `${DIALOG} .owner-form`);
    await waitForFocus(
      page,
      'ข้อความผลลัพธ์ในหน้าต่าง',
      () => document.activeElement?.closest('dialog[open] .owner-form') !== null,
    );
    const toastTexts = await page.$$eval('.toast', (toasts) => toasts.map((toast) => toast.innerText));
    assert(!toastTexts.some((text) => text.includes('เจ้าของร้าน')), 'ยังใช้การแจ้งเตือนมุมจอทั้งที่หน้าต่างบังอยู่');
    await page.keyboard.press('Escape');
    await waitForGone(page, DIALOG);
    await waitForBookingRow(page, run.bookingCode, 'รอเจ้าของร้านตัดสิน');
    await clickButton(page, 'วันนี้', '.day-nav');
  });

  await run.check('บัญชีพนักงานบันทึกผลตัดสินไม่ได้ และออกจากระบบในจังหวะที่หน้าต่างเพิ่งปิด: โฟกัสไปที่หัวข้อของฟอร์มเข้าสู่ระบบ และไม่เห็นข้อมูลของร้าน', async () => {
    await setDate(page, '#day-nav-date', SCENARIO.tomorrow);
    await clickButton(page, `รายละเอียด ${run.bookingCode}`, '.booking-table');
    await waitForText(page, 'เฉพาะเจ้าของร้านที่บันทึกผลตัดสินได้', `${DIALOG} .owner-form`);
    assert((await page.$(`${DIALOG} #owner-note`)) === null, 'บัญชีพนักงานยังเห็นช่องบันทึกผลตัดสิน');

    // เบราว์เซอร์แจ้งว่าหน้าต่างปิด (เหตุการณ์ close) ในเฟรมถัดไป ถ้าออกจากระบบก่อนเฟรมนั้น การคืนโฟกัสของหน้าต่าง
    // ที่ปิดต้องไม่ดึงโฟกัสไปจากฟอร์มเข้าสู่ระบบ (รอบ CI ที่ 6 ไม่ผ่านที่จุดนี้บนเว็บจริงขนาดมือถือ)
    // จังหวะนี้แคบกว่าหนึ่งเฟรม กดทีละครั้งจะทันบ้างไม่ทันบ้าง จึงสั่งปิดและกดออกจากระบบในคราวเดียวจากในหน้า
    await page.evaluate(() => {
      document.querySelector('dialog[open]').close();
      [...document.querySelectorAll('.staff-head button')]
        .find((button) => button.innerText.trim() === 'ออกจากระบบ')
        .click();
    });
    await waitForFocus(page, 'หัวข้อของฟอร์มเข้าสู่ระบบ', () => document.activeElement?.id === 'staff-login-title');
    const leaked = await visibleStaffContent(page);
    assert(leaked.length === 0, `ออกจากระบบแล้วยังเห็น ${leaked.join(', ')}`);
  });

  await run.check('เจ้าของร้านตัดสิน: เข้าสู่ระบบด้วยบัญชีเจ้าของร้านแล้วบันทึกผลตัดสินได้ และประวัติแยกชื่อผู้ทำของแต่ละขั้น', async () => {
    // เริ่มจากฟอร์มเข้าสู่ระบบเสมอ แม้รายการตรวจก่อนหน้าไม่ผ่านและยังค้างอยู่ในบัญชีพนักงาน
    if (await page.$(DIALOG)) {
      await page.keyboard.press('Escape');
      await waitForGone(page, DIALOG);
    }
    if (await page.$('.staff-head')) await clickButton(page, 'ออกจากระบบ', '.staff-head');
    await signIn(page, ACCOUNTS.owner);

    // หน้าพนักงานเปิดใหม่ที่วันนี้เสมอ จึงเลือกวันของรายการอีกครั้ง
    await setDate(page, '#day-nav-date', SCENARIO.tomorrow);
    await clickButton(page, `รายละเอียด ${run.bookingCode}`, '.booking-table');
    await replaceText(page, '#owner-note', 'อนุญาตให้จ่ายมัดจำในวันใช้ห้องได้เฉพาะครั้งนี้');
    await click(page, `${DIALOG} .owner-form button[type="submit"]`);
    await waitForText(page, 'บันทึกผลตัดสินแล้ว', `${DIALOG} .owner-form`);
    // ผู้ตัดสินคือเจ้าของร้าน ส่วนขั้นยืนยันและส่งเรื่องยังเป็นชื่อพนักงานที่ทำไว้
    await waitForText(page, ACCOUNTS.owner.name, `${DIALOG} .history__item`);
    await waitForText(page, ACCOUNTS.afternoon.name, `${DIALOG} .history__item`);
    await run.capture('staff-owner-decision');
    await run.inspect('หน้าพนักงาน: เจ้าของร้านบันทึกผลตัดสิน');
    await page.keyboard.press('Escape');
    await waitForGone(page, DIALOG);
    await waitUntil(
      page,
      `${run.bookingCode} ไม่ค้างรอเจ้าของร้านตัดสินแล้ว`,
      (code) =>
        [...document.querySelectorAll('.booking-table__row')].some(
          (row) => row.innerText.includes(code) && !row.innerText.includes('รอเจ้าของร้านตัดสิน'),
        ),
      run.bookingCode,
    );
    await clickButton(page, 'วันนี้', '.day-nav');
  });

  await run.check('โหลดรายการจองไม่สำเร็จ: เห็นข้อความกับปุ่มลองใหม่ แล้วโหลดได้เมื่อลองอีกครั้ง', async () => {
    await armDemoEvent(page, 'demo-fail');
    await clickButton(page, 'โหลดรายการจองใหม่', 'details.demo-tools');
    await waitForText(page, 'โหลดรายการจองไม่สำเร็จ', '#main');
    await run.inspect('หน้าพนักงาน: โหลดรายการไม่สำเร็จ');
    await clickButton(page, 'ลองโหลดอีกครั้ง', '#main');
    await waitForSelector(page, '.booking-table');
  });

  await run.check('ตัวกรองและค้นหา: กรองตามสถานะได้ บอกเมื่อไม่พบรายการ และส่งออกหน้าได้ครบทุกแถวแม้กรองอยู่', async () => {
    await replaceText(page, '#booking-search', 'zzzz');
    await waitForText(page, 'ไม่พบรายการที่ตรงกับตัวกรอง', '.day-bookings');
    await clickButton(page, 'ล้างตัวกรอง', '.day-bookings');
    await waitForSelector(page, '.booking-table');
    const closedCount = await page.$eval(
      'label:has(> input[name="status-filter"][value="closed"]) .choice-chip__count',
      (element) => Number(element.innerText),
    );
    await chooseChip(page, 'status-filter', 'closed');
    await waitUntil(
      page,
      `ตารางเหลือ ${closedCount} รายการที่ปิดแล้ว`,
      (expected) => document.querySelectorAll('.booking-table__row').length === expected,
      closedCount,
    );

    // Claude Artifact ส่งออกหน้าเป็น Markdown ได้ ตารางที่กรองอยู่และคิวที่ย่อไว้ต้องส่งออกครบทุกรายการ
    const totalCount = await page.$eval(
      'label:has(> input[name="status-filter"][value="all"]) .choice-chip__count',
      (element) => Number(element.innerText),
    );
    const queueCount = await page.$eval('#queue-title .count-pill', (pill) => Number.parseInt(pill.innerText, 10));
    const exported = await page.evaluate(() => {
      const lists = {};
      const setRows = (selector, rows) => {
        lists[selector] = { rows: rows.length, exists: document.querySelector(selector) !== null, sample: rows[0] };
      };
      window.dispatchEvent(new CustomEvent('claude:export', { detail: { setRows } }));
      return lists;
    });
    const table = exported['#day-booking-table'];
    const queue = exported['#attention-queue-list'];
    assert(table?.exists && table.rows === totalCount, `ตารางส่งออก ${table?.rows} แถว ควรได้ ${totalCount}`);
    assert(queue?.exists && queue.rows === queueCount, `คิวส่งออก ${queue?.rows} รายการ ควรได้ ${queueCount}`);
    assert(table.sample['สถานะ'] && table.sample['รหัส'], 'แถวที่ส่งออกไม่มีรหัสหรือสถานะ');

    await chooseChip(page, 'status-filter', 'all');
  });

  await run.check('วันปิดร้านในหน้าพนักงาน: บอกว่าร้านปิดและไม่มีรายการ', async () => {
    await setDate(page, '#day-nav-date', SCENARIO.closedDay);
    await waitForText(page, 'ร้านปิด จ. 21 ธ.ค. 2569 ไม่มีรายการจอง', '.day-bookings');
    await waitForText(page, 'ร้านปิด', '.day-nav');
    await clickButton(page, 'วันนี้', '.day-nav');
  });
}

async function customerSeesOutcome(run) {
  const { page } = run;

  await run.check('ลูกค้าเห็นผลต่อเนื่อง: สถานะเปลี่ยนเป็นยืนยันแล้วและมัดจำถูกบันทึก หลังพนักงานยืนยัน', async () => {
    await goTo(page, 'my-bookings');
    await waitForText(page, 'ยืนยันแล้ว', `${statusCard(run.bookingCode)} .badge`);
    await waitForText(page, 'ร้านได้รับแล้ว', statusCard(run.bookingCode));
    await run.capture('my-bookings', { fullPage: true });
    await run.inspect('การจองของฉัน');
  });

  await run.check('ลูกค้ายกเลิกเอง: เห็นผลเรื่องมัดจำก่อนยืนยัน แล้วสถานะเป็นยกเลิกแล้ว', async () => {
    await clickButton(page, 'ยกเลิกการจองนี้', statusCard(SEED.lookup.code));
    await waitForText(page, 'เรื่องมัดจำ', DIALOG);
    await run.capture('customer-cancel-dialog');
    await run.inspect('การจองของฉัน: หน้าต่างยกเลิก');
    await click(page, DIALOG_SUBMIT);
    await waitForText(page, 'ยกเลิกแล้ว', `${statusCard(SEED.lookup.code)} .badge`);
  });
}

async function rulesPageSeparatesAssumptions(run) {
  const { page } = run;

  await run.check('หน้ากติกา: แยกสิ่งที่พี่แนนยืนยัน 6 ข้อ ออกจากสมมติฐาน 12 ข้อ', async () => {
    await goTo(page, 'rules');
    await waitForText(page, 'พี่แนนยืนยันแล้ว', 'main');
    const text = await page.$eval('main', (main) => main.innerText);
    const codes = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${String(index + 1).padStart(2, '0')}`);
    for (const code of [...codes('R', 6), ...codes('A', 12)]) {
      assert(text.includes(code), `หน้ากติกาไม่มีข้อ ${code}`);
    }
    await run.capture('rules', { fullPage: true });
    await run.inspect('หน้ากติกา');
  });
}

/** จอมือถือที่แคบที่สุดที่ยังมีใช้ (320 px) ตรวจโครงของหน้าหลักทุกหน้าโดยไม่เดินเส้นทางซ้ำ */
const NARROWEST = { width: 320, height: 640 };
const MAIN_ROUTES = [
  { route: 'home', label: 'หน้าแรก', ready: '#home-title' },
  { route: 'my-bookings', label: 'การจองของฉัน', ready: '.lookup-form' },
  { route: 'staff', label: 'หน้าพนักงาน', ready: '.booking-table' },
  { route: 'rules', label: 'หน้ากติกา', ready: '#assumed-title' },
  { route: 'book', label: 'หน้าจอง', ready: '.step' },
];

async function narrowestScreenStillFits(run) {
  const { page } = run;

  await run.check('จอแคบสุด 320 px: เมนูอยู่แถวเดียว ช่องจำนวนคนแสดงเลขสองหลักครบ และหน้าหลักทุกหน้ารวมฟอร์มเข้าสู่ระบบไม่ล้นจอ', async () => {
    const original = page.viewport();
    await page.setViewport({ ...original, ...NARROWEST });
    try {
      const problems = [];
      for (const { route, label, ready } of MAIN_ROUTES) {
        await goTo(page, route);
        await waitForSelector(page, ready);
        await run.inspect(`จอ 320 px: ${label}`, { axe: false });
        const overflowPx = run.layoutAudits.at(-1).overflowPx;
        if (overflowPx > 0) problems.push(`${label} ล้น ${overflowPx}px`);
      }

      const nav = await page.$eval('.app-nav__list', (list) => ({
        rows: new Set([...list.children].map((item) => Math.round(item.getBoundingClientRect().top))).size,
        overflowPx: list.scrollWidth - list.clientWidth,
      }));
      if (nav.rows !== 1) problems.push(`เมนูขึ้น ${nav.rows} แถว`);
      if (nav.overflowPx > 0) problems.push(`เมนูล้น ${nav.overflowPx}px`);

      // หน้าจองค้างอยู่ที่ขั้นผลการจองจากช่วงต้นของการทดสอบ เริ่มรายการใหม่เพื่อกลับไปขั้นค้นหา
      if (!(await page.$('#search-attendees'))) await clickButton(page, 'จองอีกรายการ', '.result-actions');
      await replaceText(page, '#search-attendees', '16');
      const clippedPx = await page.$eval('#search-attendees', (input) => input.scrollWidth - input.clientWidth);
      if (clippedPx > 0) problems.push(`ช่องจำนวนคนตัดตัวเลขไป ${clippedPx}px`);
      await run.inspect('จอ 320 px: หน้าจอง ขั้นค้นหา', { axe: false });

      // ฟอร์มเข้าสู่ระบบตรวจเป็นขั้นสุดท้าย เพราะเมนูกว้างที่สุดตอนยังแสดงจำนวนงาน ซึ่งตรวจไปแล้วด้านบน
      await goTo(page, 'staff');
      await clickButton(page, 'ออกจากระบบ', '.staff-head');
      await waitForFocus(page, 'หัวข้อของฟอร์มเข้าสู่ระบบ', () => document.activeElement?.id === 'staff-login-title');
      await run.inspect('จอ 320 px: ฟอร์มเข้าสู่ระบบพนักงาน', { axe: false });
      const loginOverflowPx = run.layoutAudits.at(-1).overflowPx;
      if (loginOverflowPx > 0) problems.push(`ฟอร์มเข้าสู่ระบบล้น ${loginOverflowPx}px`);

      assert(problems.length === 0, problems.join(' ; '));
    } finally {
      await page.setViewport(original);
    }
  });
}

/** สรุปผลตรวจที่เก็บสะสมจากทุกหน้าเป็นรายการตรวจ */
function summarizeAudits(run) {
  const failing = (isBad, describe) => run.layoutAudits.filter(isBad).map(describe);
  const record = (name, problems) =>
    run.checks.push({ name, ok: problems.length === 0, detail: problems.join(' ; ') });

  record(
    'ทุกหน้าที่ตรวจ: ไม่ล้นจอแนวนอน',
    failing((audit) => audit.overflowPx > 0, (audit) => `${audit.label} ล้น ${audit.overflowPx}px`),
  );
  record(
    'ทุกหน้าที่ตรวจ: ไม่มีข้อความถูกบีบจนขึ้นบรรทัดใหม่แทบทุกตัวอักษร',
    failing((audit) => audit.squeezedText.length > 0, (audit) => `${audit.label}: ${audit.squeezedText.join(', ')}`),
  );
  record(
    'ทุกหน้าที่ตรวจ: ช่องกรอกมี label และปุ่มมีชื่อ',
    failing(
      (audit) => audit.unlabeledControls.length + audit.unnamedButtons.length > 0,
      (audit) => `${audit.label}: ${[...audit.unlabeledControls, ...audit.unnamedButtons].join(', ')}`,
    ),
  );
  record(
    'ทุกหน้าที่ตรวจ: เป้าสัมผัสไม่เล็กกว่า 24×24 px (WCAG 2.5.8)',
    failing((audit) => audit.smallTargets.length > 0, (audit) => `${audit.label}: ${audit.smallTargets.join(', ')}`),
  );
  record(
    'ทุกหน้าที่ตรวจ: axe-core ไม่พบข้อบกพร่องตาม WCAG 2.x ระดับ A และ AA',
    run.axeAudits
      .filter((audit) => audit.violations.length > 0)
      .map((audit) => `${audit.label}: ${audit.violations.map((violation) => `${violation.id} ×${violation.count}`).join(', ')}`),
  );
  record('ตลอดการทดสอบ: ไม่มี error ใน console ของเบราว์เซอร์', run.consoleErrors);
}
