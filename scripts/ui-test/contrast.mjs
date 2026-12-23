/**
 * วัดความต่างสีของข้อความที่อยู่เหนือภาพพื้นหลังหรือแผ่นกระจก จากสิ่งที่เบราว์เซอร์วาดจริง
 *
 * axe-core คำนวณความต่างสีจากค่าสีใน CSS จึงตรวจข้อความที่อยู่เหนือภาพถ่ายหรือแผ่นกระจกโปร่งแสงไม่ได้
 * (axe รายงานกรณีแบบนั้นว่า "ต้องตรวจเอง" ไม่นับเป็นผ่านหรือไม่ผ่าน) ไฟล์นี้จึงวัดจากภาพหน้าจอ:
 *
 *   1. จดตำแหน่งของข้อความทุกบรรทัดในส่วนนั้นและสีของตัวอักษร
 *   2. ซ่อนตัวอักษรและไอคอน ให้เหลือแต่พื้นหลังที่อยู่ใต้ข้อความ แล้วเก็บภาพของส่วนนั้น
 *   3. อ่านสีของทุกจุดใต้ข้อความแต่ละชิ้น แล้วใช้จุดที่ให้ความต่างสีต่ำที่สุดเป็นผลของข้อความนั้น
 *
 * การอ่านภาพตรวจตัวเองทุกครั้ง: วางจุดสีอ้างอิงที่รู้ค่าไว้สองมุมของส่วนนั้น ถ้าอ่านสีกลับมาไม่ตรง
 * (ถอดไฟล์ภาพผิด หรือคำนวณตำแหน่งคลาด) การวัดจะหยุดด้วยข้อผิดพลาด ไม่รายงานตัวเลขที่เชื่อไม่ได้
 * จุดภาพที่จุดสีอ้างอิงบังอยู่ (สองมุม มุมละ 8 × 8 px ดู SWATCH_PX) ไม่ถูกนับเป็นพื้นหลังของข้อความ
 *
 * กรณีแย่ที่สุด: ผู้เรียกส่ง CSS มาแทนสิ่งที่อยู่ข้างหลังด้วยสีที่ทำให้อ่านยากที่สุดได้ (extraCss)
 * แผ่นกระจกยังถูกเบราว์เซอร์วาดจริงทั้งชั้นสี การเบลอ และการเร่งสี ผลที่ได้จึงเป็นของจริง ไม่ใช่ค่าที่คำนวณเอง
 */
import { assert, freezeEndlessMotion, waitForMotionSettled } from './browser.mjs';
import { decodePng } from './png.mjs';

const MARK = 'data-ui-test-contrast';
/**
 * จุดสีอ้างอิง: มุมบนซ้ายและมุมล่างขวาของกรอบที่วัด มุมล่างขวาอยู่ท้ายไฟล์ภาพ จึงยืนยันว่าถอดไฟล์ถูกทั้งไฟล์
 * จุดสีตรึงกับจอ ไม่เป็นลูกของส่วนที่วัด จึงไม่ถูกมุมโค้งของการ์ดตัด
 */
const SWATCH_PX = 8;
const SWATCHES = [
  { corner: 'start', color: [255, 0, 128] },
  { corner: 'end', color: [0, 160, 255] },
];
/** สิ่งที่ลอยทับหน้า ซ่อนไว้ระหว่างวัด ยกเว้นชิ้นที่เป็นส่วนที่กำลังวัดเอง */
const FLOATING = ['.app-header', '.app-nav', '.toast', '.landing-progress', '.landing-dock'];
/** การลบรอยหยักที่ขอบอาจทำให้ค่าสีคลาดได้เล็กน้อย */
const SWATCH_TOLERANCE = 2;

/** ค่าเชิงเส้นของช่องสี sRGB แต่ละระดับ (0–255) ตามสูตรของ WCAG */
const LINEAR = Float64Array.from({ length: 256 }, (_, level) => {
  const srgb = level / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
});

function luminance([red, green, blue]) {
  return 0.2126 * LINEAR[red] + 0.7152 * LINEAR[green] + 0.0722 * LINEAR[blue];
}

function contrastRatio(first, second) {
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function toHex(color) {
  return `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** ทำในหน้าเว็บ: เลื่อนส่วนนั้นมากลางจอ จดข้อความ แล้วซ่อนตัวอักษรและวางจุดสีอ้างอิง */
async function prepareInPage({ selector, whiteBackdrop, extraCss, keepScroll, floating, mark, swatches, swatchPx }) {
  const nextFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const section = document.querySelector(selector);
  if (!keepScroll) {
    // จัดส่วนนั้นไว้กลางจอเอง ไม่ใช้ scrollIntoView: scroll-padding ของหน้า (ระยะเผื่อแถบที่ตรึงกับจอ)
    // ทำให้ส่วนที่สูงเกือบเท่าจอถูกจัดให้ล้นขอบจอ ทั้งที่แถบเหล่านั้นถูกซ่อนระหว่างวัดอยู่แล้ว
    const start = section.getBoundingClientRect();
    const centered = window.scrollY + start.top - (window.innerHeight - start.height) / 2;
    window.scrollTo({ top: Math.round(centered), behavior: 'instant' });
  }
  // ชิ้นที่ขยับตามการเลื่อนเข้าที่ในเฟรมถัดไป จึงรอก่อนจดตำแหน่ง
  await nextFrames();

  const parseColors = (value) =>
    [...value.matchAll(/rgba?\(([^)]+)\)/g)].map((match) => {
      const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { rgb: parts.slice(0, 3).map(Math.round), alpha: parts[3] ?? 1 };
    });

  const box = section.getBoundingClientRect();
  const texts = [];
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const content = node.textContent.trim();
    const parent = node.parentElement;
    if (!content || !parent || parent.closest('.visually-hidden')) continue;
    const style = getComputedStyle(parent);
    if (style.visibility !== 'visible') continue;
    // ข้อความสำหรับโปรแกรมอ่านหน้าจอ (sr-only ของ Tailwind) ถูกบีบเหลือกล่อง 1 px ไม่มีอะไรให้คนมองเห็น
    const parentBox = parent.getBoundingClientRect();
    if (parentBox.width <= 1 && parentBox.height <= 1) continue;

    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()]
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .map((rect) => ({ x: rect.left - box.left, y: rect.top - box.top, width: rect.width, height: rect.height }));
    if (rects.length === 0) continue;

    // ตัวอักษรไล่สี: สีของตัวอักษรโปร่งใสและพื้นไล่สีถูกตัดตามรูปตัวอักษร จึงใช้ทุกสีของการไล่สีเป็นสีตัวอักษร
    const solid = parseColors(style.color)[0];
    const isGradientText = solid.alpha === 0 && style.backgroundClip.includes('text');
    const colors = isGradientText ? parseColors(style.backgroundImage) : [solid];
    if (isGradientText) parent.setAttribute(mark, 'gradient');
    texts.push({
      text: content.slice(0, 40),
      colors: colors.map((color) => color.rgb),
      // ถ้าตัวอักษรโปร่งแสง สีที่เห็นจริงขึ้นกับพื้นหลัง วิธีวัดนี้ไม่รองรับ จึงแจ้งกลับไปให้การวัดไม่ผ่าน
      isOpaque: colors.length > 0 && colors.every((color) => color.alpha === 1),
      rects,
    });
  }

  // ชิ้นที่ลอยทับหน้าถูกซ่อน เว้นแต่ชิ้นนั้นคือส่วนที่กำลังวัด ครอบส่วนนั้นอยู่ หรืออยู่ในส่วนนั้น
  const hidden = floating.filter((floatingSelector) => {
    const element = document.querySelector(floatingSelector);
    return element !== null && !element.contains(section) && !section.contains(element);
  });
  const style = document.createElement('style');
  style.setAttribute(mark, 'style');
  style.textContent = `
    ${selector}, ${selector} * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }
    ${selector} [${mark}="gradient"] { background-image: none !important; }
    ${selector} svg { visibility: hidden !important; }
    ${hidden.length > 0 ? `${hidden.join(', ')} { visibility: hidden !important; }` : ''}
    ${whiteBackdrop ? `${selector} > figure { background: #fff !important; } ${selector} > figure > :not(figcaption) { visibility: hidden !important; }` : ''}
    ${extraCss}
  `;
  document.head.append(style);
  for (const { corner, color } of swatches) {
    const swatch = document.createElement('div');
    const left = corner === 'start' ? box.left : box.right - swatchPx;
    const top = corner === 'start' ? box.top : box.bottom - swatchPx;
    swatch.setAttribute(mark, 'swatch');
    swatch.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${swatchPx}px;height:${swatchPx}px;background:rgb(${color.join(',')});z-index:2147483647;pointer-events:none`;
    document.body.append(swatch);
  }
  await nextFrames();
  return {
    width: box.width,
    height: box.height,
    fitsViewport: box.top >= 0 && box.bottom <= window.innerHeight,
    scrollY: window.scrollY,
    texts,
  };
}

function cleanUpInPage(mark) {
  for (const element of document.querySelectorAll(`[${mark}]`)) {
    if (element.getAttribute(mark) === 'gradient') element.removeAttribute(mark);
    else element.remove();
  }
  return window.scrollY;
}

/** อ่านสีของจุดที่ตำแหน่ง (x, y) ของส่วนนั้น หน่วยเป็น CSS px */
function colorAt(image, scale, x, y) {
  const column = Math.min(image.width - 1, Math.floor(x * scale));
  const row = Math.min(image.height - 1, Math.floor(y * scale));
  const index = (row * image.width + column) * image.channels;
  return [image.pixels[index], image.pixels[index + 1], image.pixels[index + 2]];
}

function checkSwatches(image, scale, box) {
  const half = SWATCH_PX / 2;
  const centers = [
    [half, half],
    [box.width - half, box.height - half],
  ];
  SWATCHES.forEach(({ color }, index) => {
    const seen = colorAt(image, scale, ...centers[index]);
    const isSame = seen.every((channel, at) => Math.abs(channel - color[at]) <= SWATCH_TOLERANCE);
    assert(isSame, `อ่านภาพหน้าจอไม่ถูก: จุดสีอ้างอิงที่ ${index + 1} ควรเป็น ${toHex(color)} แต่อ่านได้ ${toHex(seen)}`);
  });
}

/** จุดภาพนี้อยู่ใต้จุดสีอ้างอิงหรือไม่ (เผื่อขอบอีก 1 px สำหรับการลบรอยหยัก) */
function isUnderSwatch(scale, box, column, row) {
  const reach = (SWATCH_PX + 1) * scale;
  const isAtStart = column < reach && row < reach;
  const isAtEnd = column >= box.width * scale - reach && row >= box.height * scale - reach;
  return isAtStart || isAtEnd;
}

/**
 * ความต่างสีต่ำสุดของข้อความหนึ่งชิ้น เทียบสีตัวอักษรทุกสีกับทุกจุดของพื้นหลังที่อยู่ใต้ข้อความ
 * ข้ามจุดที่จุดสีอ้างอิงบังอยู่ เพราะสีตรงนั้นไม่ใช่พื้นหลังของข้อความ (ข้อความที่ยาวถึงมุมของกรอบที่วัดจะทับจุดสีพอดี)
 */
function worstContrast(image, scale, box, { colors, rects }) {
  let brightest = { value: -1, color: [0, 0, 0] };
  let darkest = { value: 2, color: [0, 0, 0] };
  for (const rect of rects) {
    const left = Math.max(0, Math.floor(rect.x * scale));
    const top = Math.max(0, Math.floor(rect.y * scale));
    const right = Math.min(image.width, Math.ceil((rect.x + rect.width) * scale));
    const bottom = Math.min(image.height, Math.ceil((rect.y + rect.height) * scale));
    for (let row = top; row < bottom; row += 1) {
      for (let column = left; column < right; column += 1) {
        if (isUnderSwatch(scale, box, column, row)) continue;
        const index = (row * image.width + column) * image.channels;
        const color = [image.pixels[index], image.pixels[index + 1], image.pixels[index + 2]];
        const value = luminance(color);
        if (value > brightest.value) brightest = { value, color };
        if (value < darkest.value) darkest = { value, color };
      }
    }
  }
  assert(brightest.value >= 0, 'ข้อความอยู่นอกภาพที่เก็บมา');

  let worst = { ratio: Infinity, color: '', background: '' };
  for (const color of colors) {
    for (const backdrop of [brightest, darkest]) {
      const ratio = contrastRatio(luminance(color), backdrop.value);
      if (ratio < worst.ratio) worst = { ratio, color: toHex(color), background: toHex(backdrop.color) };
    }
  }
  return worst;
}

/**
 * วัดความต่างสีของข้อความทุกชิ้นในส่วนที่ระบุ คืนรายการเรียงจากค่าต่ำสุด
 * whiteBackdrop: แทนภาพพื้นหลังและชั้นตกแต่งทั้งหมดด้วยสีขาวล้วน เป็นกรณีที่อ่านยากที่สุดสำหรับข้อความสีอ่อน
 * motionProgress: จังหวะของภาพเคลื่อนไหวที่เล่นวนตอนวัด (0 = จุดเริ่มต้น ดู freezeEndlessMotion)
 * extraCss: CSS ที่ใช้เฉพาะระหว่างวัด สำหรับแทนสิ่งที่อยู่ข้างหลังแผ่นกระจกด้วยสีที่ทำให้อ่านยากที่สุด
 * keepScroll: ไม่เลื่อนหน้า ใช้กับแถบที่ตรึงอยู่กับจอ ซึ่งผู้เรียกจัดตำแหน่งของหน้าไว้แล้ว
 *
 * @returns {Promise<Array<{ text: string, ratio: number, color: string, background: string }>>}
 */
export async function measureTextContrast(
  page,
  selector,
  { whiteBackdrop = false, motionProgress = 0, extraCss = '', keepScroll = false } = {},
) {
  // เมาส์ค้างอยู่ตรงจุดที่กดครั้งล่าสุด ถ้าส่วนที่วัดเลื่อนมาอยู่ใต้เมาส์ ปุ่มจะเปลี่ยนเป็นสีตอนชี้กลางคัน
  // จึงย้ายเมาส์ไปมุมจอก่อน ผลที่วัดได้จึงเป็นของสภาพปกติเสมอ (สีตอนชี้ตรวจด้วยคู่สีใน src/design/tokens.ts)
  await page.mouse.move(0, 0);
  // การ์ดต้องลอยขึ้นมาเข้าที่ก่อน และภาพเคลื่อนไหวที่เล่นวนต้องหยุด ตำแหน่งที่จดไว้จึงตรงกับภาพที่เก็บ
  await waitForMotionSettled(page);
  const resumeMotion = await freezeEndlessMotion(page, { progress: motionProgress });
  let box;
  let screenshot;
  let scrollYAfter;
  try {
    box = await page.evaluate(prepareInPage, {
      selector,
      whiteBackdrop,
      extraCss,
      keepScroll,
      floating: FLOATING,
      mark: MARK,
      swatches: SWATCHES,
      swatchPx: SWATCH_PX,
    });
    assert(box.fitsViewport, `${selector} สูงกว่าจอ จึงเก็บภาพทั้งส่วนในครั้งเดียวไม่ได้`);
    const section = await page.$(selector);
    // เก็บภาพจากสิ่งที่อยู่บนจอตอนนี้เท่านั้น: ไม่ให้ Puppeteer เลื่อนหน้าเอง และไม่ให้ Chrome จัดหน้าใหม่เพื่อเก็บภาพนอกจอ
    // (บนจอมือถือจำลอง การจัดหน้าใหม่นั้นทำให้ตำแหน่งการเลื่อนเปลี่ยน ชิ้นที่ขยับตามการเลื่อนจึงไม่อยู่ที่เดิม)
    screenshot = await section.screenshot({ type: 'png', scrollIntoView: false, captureBeyondViewport: false });
    await section.dispose();
  } finally {
    scrollYAfter = await page.evaluate(cleanUpInPage, MARK);
    await resumeMotion();
  }
  assert(
    scrollYAfter === box.scrollY,
    `หน้าเลื่อนระหว่างเก็บภาพ (จาก ${box.scrollY} เป็น ${scrollYAfter}) ตำแหน่งของข้อความที่จดไว้จึงใช้ไม่ได้`,
  );

  const image = decodePng(screenshot);
  const scale = image.width / box.width;
  assert(Math.abs(image.height / box.height - scale) < 0.02, 'สัดส่วนของภาพที่เก็บมาไม่ตรงกับส่วนที่วัด');
  checkSwatches(image, scale, box);

  const translucent = box.texts.filter((text) => !text.isOpaque).map((text) => `"${text.text}"`);
  assert(translucent.length === 0, `ตัวอักษรโปร่งแสง วัดความต่างสีจากภาพไม่ได้: ${translucent.join(', ')}`);

  return box.texts
    .map((text) => ({ text: text.text, ...worstContrast(image, scale, box, text) }))
    .sort((first, second) => first.ratio - second.ratio);
}
