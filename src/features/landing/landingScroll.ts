import { type RefObject, useEffect, useState } from 'react';

/**
 * การเลื่อนของหน้าแรก
 *
 * 1. เลื่อนแบบนุ่มนวลไปยังส่วนที่เลือก (glideTo): ขยับตำแหน่งการเลื่อนเองทีละเฟรม ไม่ใช้ behavior: 'smooth' ของเบราว์เซอร์
 *    เพราะเบราว์เซอร์ปิดการเลื่อนแบบนุ่มนวลของตัวเองเมื่อระบบของผู้ใช้ปิดภาพเคลื่อนไหว (เช่น Windows ที่ปิด Animation effects)
 *    หน้าจึงกระโดดทันที แม้ผู้ใช้กดปุ่ม "เล่นภาพเคลื่อนไหว" ของหน้านี้แล้วก็ตาม
 * 2. สแนปทีละส่วน (แนวเดียวกับ full-page scroll): หมุนล้อเมาส์หนึ่งครั้ง หรือกด Page Down / Space หน้าเลื่อนไปจุดหยุดถัดไป
 *    จุดหยุดคือขอบบนของแต่ละส่วน ส่วนที่สูงกว่าจอมีจุดหยุดเพิ่มข้างใน เนื้อหาทุกส่วนจึงเลื่อนถึงได้เสมอ
 *    บนจอสัมผัสใช้ CSS Scroll Snap แบบ proximity แทน (ดู landing.css) เพราะการปัดนิ้วควรเป็นของเบราว์เซอร์
 * 3. บอกว่าตอนนี้อยู่ส่วนไหนของหน้า ให้แถบทางลัดเน้นลิงก์ของส่วนนั้น
 *
 * ข้อ 1 และ 2 เป็นการเคลื่อนไหว จึงทำงานเฉพาะเมื่อหน้าแรกเปิดภาพเคลื่อนไหวอยู่ (ดู landingMotion.ts)
 * เมื่อปิด หน้าเลื่อนแบบปกติของเบราว์เซอร์ทั้งหมด และไม่ว่าเปิดหรือปิด การลากแถบเลื่อนกับปุ่มลูกศรเลื่อนอิสระได้เสมอ
 */

/* ---------- ส่วนคำนวณ: ไม่แตะหน้าเว็บ และมีชุดทดสอบ (landingScroll.test.ts) ---------- */

/** ส่วนหนึ่งของหน้า: ตำแหน่งการเลื่อนที่ขอบบนของส่วนชิดขอบบนของพื้นที่ที่มองเห็น กับความสูงของส่วน */
export interface PanelBox {
  top: number;
  height: number;
}

/** ส่วนที่สูงกว่าจอ: เลื่อนภายในส่วนครั้งละไม่เกินสัดส่วนนี้ของจอ บรรทัดท้ายของจอเดิมจึงยังเห็นอยู่ในจอใหม่ */
const PAGE_STEP = 0.85;
/** ส่วนที่สูงกว่าจอไม่เกินเท่านี้ถือว่าพอดีจอ (ที่เกินเป็นระยะเว้นท้ายส่วน) ไม่ต้องมีจุดหยุดเพิ่ม */
const TALL_PANEL_SLACK_PX = 48;
/** จุดหยุดที่ห่างกันน้อยกว่านี้รวมเป็นจุดเดียว */
const MIN_STOP_GAP_PX = 24;
/** ตำแหน่งการเลื่อนอาจมีเศษของจุดภาพ จุดหยุดที่ห่างจากตำแหน่งปัจจุบันไม่เกินเท่านี้ถือว่าอยู่ที่จุดนั้นแล้ว */
const AT_STOP_TOLERANCE_PX = 2;

/**
 * จุดหยุดทั้งหมดของหน้า เรียงจากบนลงล่าง
 * ท้ายหน้าเป็นจุดหยุดสุดท้ายเสมอ ส่วนท้ายของหน้า (หมายเหตุและท้ายเว็บ) จึงเลื่อนถึงได้
 */
export function buildStops(panels: PanelBox[], viewport: number, maxScroll: number): number[] {
  const candidates: number[] = [];
  for (const { top, height } of panels) {
    candidates.push(top);
    const hidden = height - viewport;
    if (viewport > 0 && hidden > TALL_PANEL_SLACK_PX) {
      const pages = Math.ceil(hidden / (viewport * PAGE_STEP));
      // จุดสุดท้ายคือขอบล่างของส่วนชิดขอบล่างของจอพอดี
      for (let page = 1; page <= pages; page += 1) candidates.push(top + (hidden * page) / pages);
    }
  }

  const end = Math.max(0, Math.round(maxScroll));
  const sorted = candidates.map((stop) => Math.min(end, Math.max(0, Math.round(stop)))).sort((a, b) => a - b);
  const stops: number[] = [];
  for (const stop of sorted) {
    if (stops.length === 0 || stop - stops[stops.length - 1] >= MIN_STOP_GAP_PX) stops.push(stop);
  }
  if (stops.length === 0 || end - stops[stops.length - 1] >= MIN_STOP_GAP_PX) stops.push(end);
  else stops[stops.length - 1] = end;
  return stops;
}

/** จุดหยุดถัดไปจากตำแหน่งปัจจุบันในทิศที่ระบุ (1 = ลง, -1 = ขึ้น) หรือ null เมื่อสุดหน้าแล้ว */
export function findStop(stops: number[], position: number, direction: 1 | -1): number | null {
  if (direction > 0) return stops.find((stop) => stop > position + AT_STOP_TOLERANCE_PX) ?? null;
  for (let index = stops.length - 1; index >= 0; index -= 1) {
    if (stops[index] < position - AT_STOP_TOLERANCE_PX) return stops[index];
  }
  return null;
}

/** ลำดับของส่วนที่จุดสังเกตอยู่ในนั้น: ส่วนสุดท้ายที่ขอบบนอยู่เหนือหรือตรงกับจุดสังเกต */
export function findActivePanel(tops: number[], probe: number): number {
  let active = 0;
  tops.forEach((top, index) => {
    if (top <= probe) active = index;
  });
  return active;
}

const MIN_GLIDE_MS = 380;
const MAX_GLIDE_MS = 1000;

/** เวลาที่ใช้เลื่อน: ระยะสั้นเร็ว ระยะไกลนานขึ้น แต่ไม่เกินหนึ่งวินาที ผู้ใช้จึงไม่ต้องรอนานเมื่อข้ามหลายส่วน */
export function glideDuration(distance: number): number {
  return Math.round(Math.min(MAX_GLIDE_MS, Math.max(MIN_GLIDE_MS, 360 + Math.abs(distance) * 0.5)));
}

/** ออกตัวช้า เร่งกลางทาง แล้วผ่อนลงจนหยุด */
export function easeInOutCubic(progress: number): number {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
}

/**
 * ตัวกรองเหตุการณ์ของล้อเมาส์และทัชแพด
 *
 * ล้อเมาส์ส่งเหตุการณ์ครั้งละร่อง (ราว 100 px) ส่วนทัชแพดส่งค่าเล็ก ๆ ต่อเนื่อง และยังส่งต่ออีกราวหนึ่งวินาทีหลังยกนิ้ว (แรงเฉื่อย)
 * ถ้านับทุกเหตุการณ์เป็นการเลื่อนหนึ่งครั้ง การปัดทัชแพดครั้งเดียวจะข้ามไปหลายส่วน ตัวกรองนี้จึงตัดสินว่า
 * เหตุการณ์ไหนคือการเลื่อนครั้งใหม่ที่ผู้ใช้ตั้งใจ
 */
export interface WheelGate {
  /** ระหว่างที่หน้ากำลังเลื่อนไปจุดหยุด เหตุการณ์ทั้งหมดถูกกลืน */
  lockedUntil: number;
  lastAt: number;
  lastSize: number;
  /** เหตุการณ์ที่ตามมาเป็นแรงเฉื่อยของการเลื่อนครั้งก่อน */
  isTail: boolean;
  /** ระยะสะสมของการเลื่อนครั้งปัจจุบัน */
  travelled: number;
}

export function createWheelGate(): WheelGate {
  return { lockedUntil: 0, lastAt: Number.NEGATIVE_INFINITY, lastSize: 0, isTail: false, travelled: 0 };
}

/** เว้นช่วงนานกว่านี้ถือเป็นการเลื่อนครั้งใหม่ */
const NEW_GESTURE_GAP_MS = 120;
/** ค่าที่ใหญ่ขนาดนี้มาจากล้อเมาส์หรือการปัดแรง ๆ ไม่ใช่ปลายแรงเฉื่อย */
const STRONG_DELTA_PX = 50;
/** แรงเฉื่อยมีแต่ค่อย ๆ เบาลง ค่าที่ใหญ่ขึ้นเกินสัดส่วนนี้จึงแปลว่าผู้ใช้เลื่อนซ้ำ */
const PUSH_HARDER_RATIO = 1.5;
const PUSH_HARDER_MIN_PX = 8;
/** ทัชแพดส่งค่าเล็ก ๆ ต่อเนื่อง สะสมถึงระยะนี้จึงนับเป็นการเลื่อนหนึ่งครั้ง */
const TRIGGER_DISTANCE_PX = 24;

/**
 * ตัดสินเหตุการณ์ของล้อหนึ่งครั้ง คืนทิศที่ควรเลื่อนไปจุดหยุดถัดไป (1 = ลง, -1 = ขึ้น)
 * หรือ 0 เมื่อเหตุการณ์นี้ไม่นับเป็นการเลื่อนครั้งใหม่ (ผู้เรียกต้องกลืนเหตุการณ์นั้น ไม่ให้หน้าขยับ)
 */
export function judgeWheel(gate: WheelGate, now: number, delta: number): -1 | 0 | 1 {
  const size = Math.abs(delta);
  const isNewGesture = now - gate.lastAt > NEW_GESTURE_GAP_MS;
  const isPushingHarder = size >= PUSH_HARDER_MIN_PX && size > gate.lastSize * PUSH_HARDER_RATIO;
  gate.lastAt = now;
  gate.lastSize = size;

  if (now < gate.lockedUntil) {
    gate.isTail = true;
    gate.travelled = 0;
    return 0;
  }
  if (gate.isTail && !isNewGesture && size < STRONG_DELTA_PX && !isPushingHarder) return 0;

  gate.isTail = false;
  if (isNewGesture || Math.sign(delta) !== Math.sign(gate.travelled)) gate.travelled = 0;
  gate.travelled += delta;
  if (Math.abs(gate.travelled) < TRIGGER_DISTANCE_PX) return 0;

  const direction = gate.travelled > 0 ? 1 : -1;
  gate.travelled = 0;
  return direction;
}

/* ---------- ส่วนที่ทำงานกับหน้าเว็บ ---------- */

/** กล่องนอกสุดของหน้าแรก (.landing) ซึ่งบอกสถานะภาพเคลื่อนไหวและระยะที่แถบของแอปบังจอ */
const ROOT_SELECTOR = '[data-motion]';
const PANEL_SELECTOR = '[data-landing-panel]';
/** ถ้าตำแหน่งการเลื่อนต่างจากที่ตั้งไว้เกินเท่านี้ แปลว่าผู้ใช้เลื่อนเองระหว่างทาง */
const DRIFT_TOLERANCE_PX = 2;
/** หลังเลื่อนถึงจุดหยุดแล้ว กลืนเหตุการณ์ของล้อต่ออีกครู่หนึ่ง กันแรงเฉื่อยที่ยังตามมา */
const LOCK_TAIL_MS = 140;
/** ล้อเมาส์ที่รายงานเป็นจำนวนบรรทัด (Firefox): หนึ่งบรรทัดเท่ากับระยะนี้ */
const WHEEL_LINE_PX = 40;
/** จุดสังเกตว่าอยู่ส่วนไหนของหน้า: ต่ำกว่าขอบบนของพื้นที่ที่มองเห็นเป็นสัดส่วนนี้ของจอ */
const ACTIVE_PROBE = 0.4;
/** หลังไปที่ส่วนแบบทันที ตรวจตำแหน่งซ้ำทุกเฟรมนานเท่านี้ (ดู settleAt) */
const SETTLE_MS = 300;

interface Glide {
  target: number;
  cancel: () => void;
}

let activeGlide: Glide | null = null;
let cancelSettle: (() => void) | null = null;

function maxScrollTop(): number {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

/**
 * ระยะที่แถบของแอปซึ่งตรึงอยู่กับจอบังพื้นที่ที่มองเห็น: แถบบนบนจอกว้าง แถบเมนูล่างบนมือถือ
 * CSS เป็นผู้รู้ว่าจอขนาดไหนตรึงแถบไหน จึงประกาศไว้เป็น scroll-margin ของกล่องนอกสุดของหน้าแรก (ดู .landing ใน landing.css)
 * แล้วอ่านจากตรงนั้น เบราว์เซอร์แปลงค่าเป็นจุดภาพให้แล้ว
 */
function readInsets(root: Element | null): { top: number; bottom: number } {
  if (!root) return { top: 0, bottom: 0 };
  const style = getComputedStyle(root);
  return {
    top: Number.parseFloat(style.scrollMarginTop) || 0,
    bottom: Number.parseFloat(style.scrollMarginBottom) || 0,
  };
}

/**
 * ตำแหน่งการเลื่อนที่ขอบบนของส่วนชิดขอบบนของพื้นที่ที่มองเห็น
 * ส่วนแรกของหน้าเริ่มที่ต้นหน้าเสมอ เพราะเหนือส่วนแรกมีเพียงแถบบน
 */
export function stopOfPanel(panel: HTMLElement): number {
  const root = panel.closest(ROOT_SELECTOR);
  if (panel === root?.querySelector(PANEL_SELECTOR)) return 0;
  const top = panel.getBoundingClientRect().top + window.scrollY - readInsets(root).top;
  return Math.round(Math.min(maxScrollTop(), Math.max(0, top)));
}

interface PageLayout {
  ids: string[];
  boxes: PanelBox[];
  /** ท้ายหน้าที่อยู่ใต้ส่วนสุดท้าย (หมายเหตุและท้ายเว็บ) นับเป็นอีกหนึ่งส่วนตอนคิดจุดหยุด */
  tail: PanelBox;
  /** ความสูงของพื้นที่ที่มองเห็น ไม่รวมส่วนที่แถบบนและแถบเมนูล่างบังอยู่ */
  viewport: number;
  maxScroll: number;
}

function measureLayout(root: HTMLElement): PageLayout | null {
  const panels = [...root.querySelectorAll<HTMLElement>(PANEL_SELECTOR)];
  if (panels.length === 0) return null;
  const inset = readInsets(root);
  const scrollY = window.scrollY;
  const viewport = window.innerHeight - inset.top - inset.bottom;
  const maxScroll = maxScrollTop();
  const boxes = panels.map((panel) => {
    const top = stopOfPanel(panel);
    return { top, height: panel.getBoundingClientRect().bottom + scrollY - inset.top - top };
  });
  const last = boxes[boxes.length - 1];
  const tailTop = last.top + last.height;
  return {
    ids: panels.map((panel) => panel.dataset.landingPanel ?? ''),
    boxes,
    // ท้ายหน้ายาวขึ้นได้เมื่อผู้ใช้กางรายการเครดิตภาพหรือเครื่องมือทดสอบ ถ้ายาวกว่าจอ ต้องมีจุดหยุดข้างในเหมือนส่วนอื่น
    tail: { top: tailTop, height: Math.max(0, maxScroll + viewport - tailTop) },
    viewport,
    maxScroll,
  };
}

/** ไปที่ตำแหน่งนั้นทันที (ใช้เมื่อหน้าแรกปิดภาพเคลื่อนไหว และตอนเปิดหน้ามาที่ส่วนย่อยโดยตรง) */
export function jumpTo(top: number): void {
  activeGlide?.cancel();
  cancelSettle?.();
  window.scrollTo(0, top);
}

/**
 * หลังไปที่ส่วนแบบทันที ตำแหน่งของส่วนยังขยับได้อีกครู่หนึ่ง จึงตรวจซ้ำแล้วจัดให้ตรงอีกครั้ง
 * - ทุกเฟรมในช่วงสั้น ๆ หลังจากนั้น: เมื่อระบบขอลดการเคลื่อนไหว base.css ตั้ง transition ของทุกชิ้นเป็น 0.01ms
 *   ค่าที่เพิ่งเปลี่ยน (เช่น ระยะขอบของหน้าก่อน ตอนกดย้อนกลับมาที่ #home/rooms) จึงยังเป็นค่าเดิมอยู่ชั่วครู่
 *   วัดบน Chromium ได้ 3 เฟรม ตัวที่วัดเจอแก้ที่ต้นเหตุแล้วใน shell.css (.app__main) ส่วนนี้กันกรณีอื่นที่ยังไม่เจอ
 * - เมื่อฟอนต์พร้อม: ฟอนต์ที่มาถึงทีหลังเปลี่ยนความสูงของข้อความเหนือส่วนนี้ได้
 * หยุดตรวจทันทีที่ตำแหน่งการเลื่อนไม่อยู่ที่เดิม เพราะแปลว่าผู้ใช้เลื่อนเอง เบราว์เซอร์ขยับให้แล้ว
 * หรือเบราว์เซอร์คืนตำแหน่งเดิมหลังโหลดหน้าซ้ำ
 */
function settleAt(panel: HTMLElement): () => void {
  const startedAt = performance.now();
  let expected = window.scrollY;
  let frame = 0;
  let isActive = true;

  const stop = () => {
    isActive = false;
    cancelAnimationFrame(frame);
  };
  const realign = (): boolean => {
    if (!isActive) return false;
    if (!panel.isConnected || Math.abs(window.scrollY - expected) > DRIFT_TOLERANCE_PX) {
      stop();
      return false;
    }
    const top = stopOfPanel(panel);
    if (Math.abs(top - window.scrollY) >= 1) window.scrollTo(0, top);
    expected = window.scrollY;
    return true;
  };
  const onFrame = (now: number) => {
    if (realign() && now - startedAt < SETTLE_MS) frame = requestAnimationFrame(onFrame);
  };

  frame = requestAnimationFrame(onFrame);
  void document.fonts?.ready.then(realign);
  return stop;
}

/**
 * เลื่อนไปที่ตำแหน่งนั้นแบบนุ่มนวล คืน true เมื่อไปถึง และ false เมื่อถูกขัดกลางทาง
 * ผู้ใช้ขัดได้เสมอ: แตะจอ ลากแถบเลื่อน หรือกดปุ่มลูกศร แล้วการเลื่อนนี้หยุดทันที ไม่แย่งการควบคุม
 */
export function glideTo(top: number, duration = glideDuration(top - window.scrollY)): Promise<boolean> {
  activeGlide?.cancel();
  const from = window.scrollY;
  const distance = top - from;
  if (Math.abs(distance) < 1) return Promise.resolve(true);
  cancelSettle?.();

  return new Promise((resolve) => {
    const root = document.documentElement;
    let frame = 0;
    let startedAt: number | null = null;
    let expected = from;

    const finish = (hasArrived: boolean) => {
      cancelAnimationFrame(frame);
      window.removeEventListener('touchstart', interrupt);
      if (activeGlide === glide) {
        activeGlide = null;
        delete root.dataset.landingGlide;
      }
      resolve(hasArrived);
    };
    const interrupt = () => finish(false);
    const step = (now: number) => {
      if (Math.abs(window.scrollY - expected) > DRIFT_TOLERANCE_PX) {
        finish(false);
        return;
      }
      startedAt ??= now;
      const progress = Math.min(1, (now - startedAt) / duration);
      window.scrollTo(0, from + distance * easeInOutCubic(progress));
      // อ่านตำแหน่งจริงกลับมา เพราะเบราว์เซอร์ปัดเศษและไม่ให้เลื่อนเกินท้ายหน้า
      expected = window.scrollY;
      if (progress < 1) frame = requestAnimationFrame(step);
      else finish(true);
    };
    const glide: Glide = { target: top, cancel: interrupt };

    activeGlide = glide;
    // ระหว่างเลื่อนเอง ปิด CSS Scroll Snap ไว้ (landing.css) มิฉะนั้นเบราว์เซอร์จะดึงตำแหน่งกลับไปจุดสแนปทุกเฟรม
    root.dataset.landingGlide = 'on';
    window.addEventListener('touchstart', interrupt, { passive: true });
    frame = requestAnimationFrame(step);
  });
}

/** ไปที่ส่วนนั้นของหน้า: แบบนุ่มนวลเมื่อ smooth เป็นจริง มิฉะนั้นไปทันที */
export function goToPanel(panel: HTMLElement, smooth: boolean): void {
  const top = stopOfPanel(panel);
  if (smooth) {
    void glideTo(top);
    return;
  }
  jumpTo(top);
  cancelSettle = settleAt(panel);
}

const SPACE_BELONGS_TO = 'button, input, select, textarea, summary, [contenteditable], iframe';
const PAGING_BELONGS_TO = 'input, select, textarea, [contenteditable]';
/** หน้าต่างที่เปิดทับหน้า (Modal) เลื่อนเนื้อหาของตัวเอง การสแนปของหน้าต้องไม่ยุ่ง */
const OVERLAY = 'dialog';

function isInOverlay(event: Event): boolean {
  return event.target instanceof Element && event.target.closest(OVERLAY) !== null;
}

/** ปุ่มที่เบราว์เซอร์ใช้เลื่อนหน้าทีละจอ: คืนว่าควรไปจุดหยุดไหน หรือ null เมื่อปุ่มนั้นไม่เกี่ยวกับการเลื่อนหน้า */
export type PagingMove = 'next' | 'previous' | 'first' | 'last';

function pagingMove(event: KeyboardEvent): PagingMove | null {
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || isInOverlay(event)) return null;
  const target = event.target instanceof Element ? event.target : null;
  if (event.key === ' ') {
    // Space เป็นของปุ่มและช่องกรอกที่ได้โฟกัสอยู่ นอกนั้นเบราว์เซอร์ใช้เลื่อนหน้า
    if (target?.closest(SPACE_BELONGS_TO)) return null;
    return event.shiftKey ? 'previous' : 'next';
  }
  if (target?.closest(PAGING_BELONGS_TO)) return null;
  if (event.key === 'PageDown') return 'next';
  if (event.key === 'PageUp') return 'previous';
  if (event.key === 'Home') return 'first';
  if (event.key === 'End') return 'last';
  return null;
}

function wheelPixels(event: WheelEvent): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * WHEEL_LINE_PX;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * window.innerHeight;
  return event.deltaY;
}

/**
 * ผูกการเลื่อนของหน้าแรกเข้ากับหน้าเว็บ คืนชื่อของส่วนที่ผู้ใช้อยู่ตอนนี้ (ค่าของ data-landing-panel)
 * การบอกตำแหน่งทำงานเสมอ ส่วนการสแนปทำงานเฉพาะเมื่อ isMotionOn เป็นจริง
 */
export function useLandingScroll(rootRef: RefObject<HTMLElement | null>, isMotionOn: boolean): string {
  const [activePanel, setActivePanel] = useState('');

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const layout = measureLayout(root);
      if (!layout) return;
      const probe = window.scrollY + layout.viewport * ACTIVE_PROBE;
      const index = findActivePanel(layout.boxes.map((box) => box.top), probe);
      setActivePanel(layout.ids[index]);
    };
    // เหตุการณ์ scroll มาถี่กว่าที่จอวาด จึงคิดตำแหน่งไม่เกินเฟรมละครั้ง
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [rootRef]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !isMotionOn) return undefined;
    const gate = createWheelGate();

    /** เลื่อนไปจุดหยุดตามที่ขอ คืน false เมื่อไม่มีจุดหยุดให้ไป (อยู่สุดหน้าแล้ว) */
    const advance = (move: PagingMove): boolean => {
      const layout = measureLayout(root);
      if (!layout) return false;
      const stops = buildStops([...layout.boxes, layout.tail], layout.viewport, layout.maxScroll);
      // กดซ้ำระหว่างที่หน้ายังเลื่อนอยู่: นับต่อจากจุดที่กำลังจะไปถึง ไม่ใช่จากตำแหน่งกลางทาง
      const from = activeGlide?.target ?? window.scrollY;
      let target: number | null;
      if (move === 'first') target = stops[0];
      else if (move === 'last') target = stops[stops.length - 1];
      else target = findStop(stops, from, move === 'next' ? 1 : -1);
      if (target === null || Math.abs(target - from) <= AT_STOP_TOLERANCE_PX) return false;
      const duration = glideDuration(target - window.scrollY);
      gate.lockedUntil = performance.now() + duration + LOCK_TAIL_MS;
      void glideTo(target, duration);
      return true;
    };

    const onWheel = (event: WheelEvent) => {
      // Ctrl + ล้อคือการซูม และการเลื่อนแนวนอนไม่เกี่ยวกับการสแนป
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || isInOverlay(event)) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const delta = wheelPixels(event);
      if (delta === 0) return;
      const direction = judgeWheel(gate, event.timeStamp, delta);
      // สุดหน้าแล้วไม่มีจุดหยุดให้ไป: ปล่อยให้เบราว์เซอร์จัดการตามปกติ
      if (direction === 0 || advance(direction > 0 ? 'next' : 'previous')) event.preventDefault();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const move = pagingMove(event);
      if (move !== null && advance(move)) event.preventDefault();
    };

    // ต้องไม่เป็น passive จึงจะกลืนเหตุการณ์ของล้อได้
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    document.documentElement.dataset.landingSnap = 'on';
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      delete document.documentElement.dataset.landingSnap;
      activeGlide?.cancel();
    };
  }, [rootRef, isMotionOn]);

  return activePanel;
}
