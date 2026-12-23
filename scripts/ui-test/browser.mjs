/**
 * เครื่องมือขับเบราว์เซอร์สำหรับชุดทดสอบหน้าจอ
 * ทุกฟังก์ชันทำงานแบบเดียวกับผู้ใช้ (คลิก พิมพ์ เลือก) และรอผลจากหน้าจอ ไม่เรียกโค้ดของแอปโดยตรง
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SELECT_ALL_MODIFIER = process.platform === 'darwin' ? 'Meta' : 'Control';

/**
 * เวลารอสูงสุดของแต่ละขั้น คำขอจำลองของเว็บที่เก็บข้อมูลในเบราว์เซอร์ใช้เวลาราวครึ่งวินาที
 * เว็บที่ใช้ฐานข้อมูลต้องรอนานกว่านี้ ui-smoke.mjs เป็นผู้ตั้ง
 */
export const WAIT = { timeout: 8000 };

// เลือก Chrome ก่อน เพราะเป็นเบราว์เซอร์เดียวกับที่ CI ใช้ทดสอบ
const BROWSER_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
];

/** หา Chrome หรือ Edge ที่ติดตั้งในเครื่อง ระบุเองได้ด้วยตัวแปร BROWSER_PATH */
export function findBrowser() {
  const found = [process.env.BROWSER_PATH, ...BROWSER_CANDIDATES].find(
    (candidate) => candidate && existsSync(candidate),
  );
  if (!found) throw new Error('ไม่พบ Edge หรือ Chrome ในเครื่อง ระบุที่อยู่ไฟล์ด้วยตัวแปร BROWSER_PATH');
  return found;
}

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** รอจนกว่าเงื่อนไขในหน้าเว็บจะเป็นจริง ถ้าหมดเวลาให้บอกว่ากำลังรออะไร */
export async function waitUntil(page, description, predicate, ...args) {
  try {
    return await page.waitForFunction(predicate, WAIT, ...args);
  } catch {
    throw new Error(`รอไม่สำเร็จ: ${description}`);
  }
}

export async function waitForSelector(page, selector) {
  try {
    return await page.waitForSelector(selector, WAIT);
  } catch {
    throw new Error(`ไม่พบ ${selector}`);
  }
}

export function waitForText(page, text, scope = 'body') {
  return waitUntil(
    page,
    `ข้อความ "${text}" ใน ${scope}`,
    (selector, expected) =>
      [...document.querySelectorAll(selector)].some((node) => node.innerText.includes(expected)),
    scope,
    text,
  );
}

export function waitForNoText(page, text, scope = 'body') {
  return waitUntil(
    page,
    `ข้อความ "${text}" หายจาก ${scope}`,
    (selector, unexpected) =>
      [...document.querySelectorAll(selector)].every((node) => !node.innerText.includes(unexpected)),
    scope,
    text,
  );
}

/**
 * ให้คำตอบของการบันทึกครั้งถัดไปหายระหว่างทาง: ฐานข้อมูลบันทึกแล้ว แต่หน้าเว็บเห็นเหมือนการเชื่อมต่อขาด
 * คืนฟังก์ชันที่ตรวจว่าเกิดขึ้นจริงแล้ว และเลิกดักคำขอ
 */
export async function loseNextSaveReply(page) {
  const session = await page.createCDPSession();
  let isLost = false;
  session.on('Fetch.requestPaused', ({ requestId, request }) => {
    const command = isLost || request.method !== 'POST' ? 'Fetch.continueRequest' : 'Fetch.failRequest';
    if (command === 'Fetch.failRequest') isLost = true;
    session
      .send(command, { requestId, ...(command === 'Fetch.failRequest' ? { errorReason: 'ConnectionReset' } : {}) })
      .catch(() => {});
  });
  await session.send('Fetch.enable', { patterns: [{ urlPattern: '*:commit*', requestStage: 'Response' }] });
  return async () => {
    await session.detach();
    assert(isLost, 'ไม่มีการบันทึกที่คำตอบหาย ชุดทดสอบจึงยังไม่ได้ทดสอบกรณีนี้');
  };
}

export function waitForFocus(page, description, matchesActiveElement, ...args) {
  return waitUntil(page, `โฟกัสอยู่ที่ ${description}`, matchesActiveElement, ...args);
}

export function waitForGone(page, selector) {
  return waitUntil(page, `${selector} หายไป`, (target) => !document.querySelector(target), selector);
}

/**
 * รอจนส่วนที่ระบุเลื่อนมาอยู่ครึ่งบนของจอและหน้าหยุดเลื่อนแล้ว
 * การเลื่อนแบบนุ่มนวลใช้เวลาหลายเฟรม จึงดูว่าตำแหน่งนิ่งติดกันหลายเฟรม ไม่ใช่รอเวลาตายตัว
 */
export function waitForScrolledTo(page, selector) {
  return waitUntil(
    page,
    `หน้าเลื่อนมาที่ ${selector} แล้วหยุดนิ่ง`,
    (target) =>
      new Promise((resolve) => {
        const STILL_FRAMES = 8;
        let lastTop = Number.NaN;
        let stillFrames = 0;
        const tick = () => {
          const top = document.querySelector(target)?.getBoundingClientRect().top ?? Number.NaN;
          const isInUpperHalf = top >= 0 && top < window.innerHeight / 2;
          stillFrames = isInUpperHalf && top === lastTop ? stillFrames + 1 : 0;
          lastTop = top;
          if (stillFrames >= STILL_FRAMES) resolve(true);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
    selector,
  );
}

/**
 * รอให้ภาพเคลื่อนไหวที่มีจุดจบเล่นจบ เช่น การ์ดที่ลอยขึ้นมาตอนเปิดหน้า หน้าต่าง และการแจ้งเตือน
 * ไม่รอภาพเคลื่อนไหวที่เล่นวน และไม่รอภาพเคลื่อนไหวที่ผูกกับตำแหน่งการเลื่อน เพราะสองแบบนั้นไม่จบเอง
 */
export function waitForMotionSettled(page) {
  return waitUntil(page, 'ภาพเคลื่อนไหวที่มีจุดจบเล่นจบ', () =>
    document.getAnimations().every((animation) => {
      const isTimeBased = animation.timeline === document.timeline;
      const isEndless = animation.effect?.getComputedTiming().endTime === Infinity;
      return !isTimeBased || isEndless || animation.playState !== 'running';
    }),
  );
}

/**
 * หยุดภาพเคลื่อนไหวที่เล่นวนไว้ที่จุดเดียวกันทุกครั้ง ภาพหน้าจอและการวัดสีจึงได้ผลเดิมทุกครั้งที่รัน
 * progress คือตำแหน่งในรอบแรกของแต่ละภาพเคลื่อนไหว: 0 = จุดเริ่มต้น 0.5 = กลางรอบ
 * คืนฟังก์ชันสำหรับเล่นต่อจากจุดที่หยุดไว้
 */
export async function freezeEndlessMotion(page, { progress = 0 } = {}) {
  const frozen = await page.evaluateHandle(
    (position) =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.timeline === document.timeline &&
            animation.effect?.getComputedTiming().endTime === Infinity &&
            animation.playState === 'running',
        )
        .map((animation) => {
          const resumeAt = animation.currentTime;
          const { delay, duration } = animation.effect.getComputedTiming();
          animation.pause();
          // progress 0 หยุดไว้ก่อนช่วงหน่วงเวลา ชิ้นนั้นจึงอยู่ในสภาพเดียวกับตอนที่ยังไม่เริ่มเคลื่อนไหว
          animation.currentTime = position === 0 ? 0 : delay + duration * position;
          return { animation, resumeAt };
        }),
    progress,
  );
  return async () => {
    // หน้าอาจเปลี่ยนไปแล้วระหว่างนั้น ภาพเคลื่อนไหวชุดเดิมจึงไม่มีให้เล่นต่อ ไม่ถือเป็นข้อผิดพลาด
    await page
      .evaluate((list) => {
        for (const { animation, resumeAt } of list) {
          animation.currentTime = resumeAt;
          animation.play();
        }
      }, frozen)
      .catch(() => {});
    await frozen.dispose().catch(() => {});
  };
}

/**
 * กดแบบผู้ใช้: เลื่อนเป้าหมายมากลางจอ ตรวจว่าไม่มีส่วนอื่นบังจุดที่จะกด แล้วจึงกด
 * ถ้าถูกบัง (เช่น แถบบนที่ตรึงไว้ หรือการแจ้งเตือน) ถือว่าไม่ผ่าน เพราะผู้ใช้จริงก็กดไม่โดน
 */
async function clickHandle(page, handle, description) {
  const target = await handle.evaluate((element) => {
    element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const hit = document.elementFromPoint(x, y);
    const isReachable = hit !== null && (element.contains(hit) || Boolean(hit.closest('label')?.contains(element)));
    return { x, y, isReachable, blocker: hit && !isReachable ? hit.outerHTML.slice(0, 90) : '' };
  });
  assert(target.isReachable, `${description} กดไม่ได้ เพราะถูกบังโดย ${target.blocker || 'ส่วนที่อยู่นอกจอ'}`);
  await page.mouse.click(target.x, target.y);
}

/** กดส่วนที่ระบุด้วย CSS selector */
export async function click(page, selector) {
  await clickHandle(page, await waitForSelector(page, selector), selector);
}

/** คลิกปุ่มหรือลิงก์จากชื่อที่ผู้ใช้และโปรแกรมอ่านหน้าจอเห็น (aria-label ก่อน แล้วจึงข้อความบนปุ่ม) */
export async function clickButton(page, name, scope = 'body') {
  const handle = await waitUntil(
    page,
    `ปุ่ม "${name}" ใน ${scope}`,
    (selector, expected) => {
      for (const root of document.querySelectorAll(selector)) {
        const match = [...root.querySelectorAll('button, a[href]')].find(
          (element) => (element.getAttribute('aria-label') ?? element.innerText.trim()) === expected && !element.disabled,
        );
        if (match) return match;
      }
      return null;
    },
    scope,
    name,
  );
  await clickHandle(page, handle.asElement(), `ปุ่ม "${name}"`);
}

/** คลิกตัวเลือกแบบ label (ช่องติ๊ก radio หรือชิป) จากข้อความที่ผู้ใช้เห็น */
export async function clickLabel(page, text, scope = 'body') {
  const handle = await waitUntil(
    page,
    `ตัวเลือก "${text}" ใน ${scope}`,
    (selector, expected) => {
      for (const root of document.querySelectorAll(selector)) {
        const match = [...root.querySelectorAll('label')].find((label) => label.innerText.includes(expected));
        if (match) return match;
      }
      return null;
    },
    scope,
    text,
  );
  await clickHandle(page, handle.asElement(), `ตัวเลือก "${text}"`);
}

/** แทนข้อความในช่องกรอกด้วยการเลือกทั้งหมดแล้วพิมพ์ทับ */
export async function replaceText(page, selector, value) {
  await click(page, selector);
  await page.keyboard.down(SELECT_ALL_MODIFIER);
  await page.keyboard.press('KeyA');
  await page.keyboard.up(SELECT_ALL_MODIFIER);
  await page.keyboard.press('Backspace');
  if (value) await page.keyboard.type(value);
}

/**
 * ตั้งค่าช่องวันที่เหมือนผู้ใช้เลือกจากปฏิทิน
 * พิมพ์ตรง ๆ ไม่ได้เพราะลำดับวัน/เดือน/ปีของช่องขึ้นกับภาษาของเครื่องที่รันทดสอบ
 */
export async function setDate(page, selector, isoDate) {
  await waitForSelector(page, selector);
  await page.$eval(
    selector,
    (input, value) => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setValue.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    isoDate,
  );
}

/** เลือกตัวเลือกแบบชิป (radio ที่ซ่อนอยู่ใน label) ด้วยการคลิกที่ label */
export function chooseChip(page, inputName, value) {
  return click(page, `label:has(> input[name="${inputName}"][value="${value}"])`);
}

/** ตรวจโครงหน้าปัจจุบัน: ล้นจอแนวนอน ข้อความถูกบีบ ช่องกรอกไม่มี label ปุ่มไม่มีชื่อ และเป้าสัมผัสที่เล็กเกินไป */
export function auditLayout(page) {
  return page.evaluate(() => {
    const MIN_TARGET_PX = 24;
    const MIN_CHARS_PER_LINE = 3;
    const root = document.documentElement;
    const describe = (element) => element.id || element.getAttribute('aria-label') || element.outerHTML.slice(0, 70);
    const isVisible = (element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden';
    };
    const hasLabel = (element) =>
      Boolean(element.labels?.length || element.getAttribute('aria-label') || element.getAttribute('aria-labelledby'));
    // ช่องติ๊กและ radio กดได้ทั้ง label จึงวัดขนาดจาก label
    const tapTarget = (element) =>
      element.matches('input[type="radio"], input[type="checkbox"]') ? (element.closest('label') ?? element) : element;
    // ลิงก์ที่อยู่กลางประโยคได้รับยกเว้นตาม WCAG 2.5.8
    const isInlineLink = (element) => element.matches('a, .link-button') && element.closest('p, .plain-list') !== null;

    const controls = [...document.querySelectorAll('input:not([type="hidden"]), select, textarea')];
    const buttons = [...document.querySelectorAll('button, a[href], summary')];
    const smallTargets = [...controls, ...buttons]
      .filter((element) => !isInlineLink(element))
      .map(tapTarget)
      .filter(isVisible)
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width < MIN_TARGET_PX || box.height < MIN_TARGET_PX;
      })
      .map(describe);

    // ข้อความที่เหลือที่แคบจนขึ้นบรรทัดใหม่แทบทุกตัวอักษร: หน้าไม่ล้นจอแต่อ่านไม่ได้
    // นับจำนวนบรรทัดจริงของข้อความแต่ละช่วง (ไม่ดูความกว้างกล่อง เพราะชิปวันที่ตั้งใจให้แคบและซ้อนสามบรรทัด)
    const countLines = (textNode) => {
      const range = document.createRange();
      range.selectNodeContents(textNode);
      return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    };
    const squeezedText = [];
    const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = textWalker.nextNode(); node; node = textWalker.nextNode()) {
      const text = node.textContent.trim();
      const parent = node.parentElement;
      if (text.length < 6 || !parent || !isVisible(parent) || parent.closest('.visually-hidden, thead')) continue;
      const lines = countLines(node);
      if (lines >= 3 && text.length / lines < MIN_CHARS_PER_LINE) squeezedText.push(`"${text.slice(0, 30)}"`);
    }

    return {
      overflowPx: root.scrollWidth - root.clientWidth,
      squeezedText: [...new Set(squeezedText)],
      unlabeledControls: controls.filter((element) => !hasLabel(element)).map(describe),
      unnamedButtons: buttons
        // ใช้ textContent เพราะ innerText ว่างเมื่อปุ่มอยู่ใน <details> ที่ยังปิดอยู่
        .filter((element) => !(element.textContent.trim() || element.getAttribute('aria-label')))
        .map(describe),
      smallTargets: [...new Set(smallTargets)],
    };
  });
}

/** ตรวจการเข้าถึงของหน้าปัจจุบันด้วย axe-core ตามเกณฑ์ WCAG 2.x ระดับ A และ AA */
export async function runAxe(page) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(AXE_SOURCE);
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      // ให้ axe โหลดล่วงหน้าเฉพาะสื่อ ไม่ดาวน์โหลด stylesheet มาอ่านเอง: ไม่มีกฎในชุดนี้ที่ใช้
      // และ CSP ของเว็บจริงจะบล็อกคำขอแบบนั้น จนขึ้นเป็น error ใน console ที่ไม่ได้มาจากเว็บ
      preload: { assets: ['media'] },
      // ไม่ตรวจเข้าไปในกรอบของเว็บอื่น (แผนที่ Google บนหน้าแรก): เนื้อหาในนั้นไม่ใช่ของเว็บนี้
      // สิ่งที่เป็นของเว็บนี้คือตัวกรอบ ซึ่งกฎ frame-title ยังตรวจว่ามีชื่อ
      iframes: false,
    });
    return violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      count: violation.nodes.length,
      examples: violation.nodes.slice(0, 3).map((node) => ({
        target: node.target.join(' '),
        detail: [...node.any, ...node.all, ...node.none].map((item) => item.message).join(' | ').slice(0, 260),
      })),
    }));
  });
}
