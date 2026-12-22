import { useEffect, useState } from 'react';
import type { KeyValueStorage } from '../../services/storage';
import { browserStorage } from '../../state/services';

const STORAGE_KEY = 'spacebar.landing-motion.v1';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** สิ่งที่ผู้ใช้กดเลือกเองจากปุ่มในส่วนแรกของหน้า */
export type MotionChoice = 'on' | 'off';

/**
 * ภาพเคลื่อนไหวของหน้าแรก (ภาพพื้นหลังที่ค่อย ๆ ขยาย แสงสี และการเคลื่อนไหวตอนเลื่อน)
 *
 * - ค่าเริ่มต้นตามที่ระบบของผู้ใช้ขอ: ถ้าตั้งให้ลดการเคลื่อนไหว (prefers-reduced-motion) หน้าเริ่มแบบนิ่ง
 * - ผู้ใช้กดปุ่มในส่วนแรกเพื่อหยุดหรือเล่นได้เสมอ สิ่งที่กดเลือกเองมาก่อนค่าของระบบ และถูกจำไว้ในเบราว์เซอร์
 *   (WCAG 2.2.2: สิ่งที่เคลื่อนไหวเองนานเกิน 5 วินาทีต้องมีทางให้ผู้ใช้หยุด)
 */
export function readMotionChoice(storage: KeyValueStorage | null): MotionChoice | null {
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    return stored === 'on' || stored === 'off' ? stored : null;
  } catch {
    return null;
  }
}

export function writeMotionChoice(storage: KeyValueStorage | null, choice: MotionChoice): void {
  try {
    storage?.setItem(STORAGE_KEY, choice);
  } catch {
    // พื้นที่เต็มหรือถูกปิดกั้น: ค่าที่เลือกยังมีผลจนกว่าจะปิดหน้า
  }
}

/** สิ่งที่ผู้ใช้เลือกเองมาก่อนเสมอ ถ้ายังไม่เคยเลือก ใช้ตามที่ระบบของผู้ใช้ขอ */
export function resolveMotion(choice: MotionChoice | null, systemPrefersReduced: boolean): boolean {
  return choice === null ? !systemPrefersReduced : choice === 'on';
}

/** สถานะเปิดปิดภาพเคลื่อนไหวของหน้าแรก กับฟังก์ชันสลับ */
export function useLandingMotion(): [isOn: boolean, toggle: () => void] {
  const [choice, setChoice] = useState(() => readMotionChoice(browserStorage));
  const [systemPrefersReduced, setSystemPrefersReduced] = useState(
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
  );

  useEffect(() => {
    // ผู้ใช้เปลี่ยนการตั้งค่าของระบบระหว่างเปิดหน้าอยู่: มีผลทันทีถ้ายังไม่เคยกดเลือกเอง
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setSystemPrefersReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const isOn = resolveMotion(choice, systemPrefersReduced);
  const toggle = () => {
    const next: MotionChoice = isOn ? 'off' : 'on';
    writeMotionChoice(browserStorage, next);
    setChoice(next);
  };
  return [isOn, toggle];
}
