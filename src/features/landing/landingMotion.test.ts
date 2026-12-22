import { describe, expect, it } from 'vitest';
import { type KeyValueStorage, MemoryStorage } from '../../services/storage';
import { readMotionChoice, resolveMotion, writeMotionChoice } from './landingMotion';

const brokenStorage: KeyValueStorage = {
  getItem() {
    throw new Error('ถูกปิดกั้น');
  },
  setItem() {
    throw new Error('ถูกปิดกั้น');
  },
  removeItem() {},
};

describe('การเปิดปิดภาพเคลื่อนไหวของหน้าแรก', () => {
  it('ยังไม่เคยกดเลือก: ทำตามการตั้งค่าของระบบ', () => {
    const choice = readMotionChoice(new MemoryStorage());
    expect(choice).toBeNull();
    expect(resolveMotion(choice, false)).toBe(true);
    expect(resolveMotion(choice, true)).toBe(false);
  });

  it('สิ่งที่ผู้ใช้กดเลือกเองมาก่อนการตั้งค่าของระบบ ทั้งหยุดและเล่น', () => {
    expect(resolveMotion('off', false)).toBe(false);
    expect(resolveMotion('on', true)).toBe(true);
  });

  it('จำสิ่งที่ผู้ใช้เลือกไว้ และไม่สนใจค่าที่ไม่รู้จัก', () => {
    const storage = new MemoryStorage();
    writeMotionChoice(storage, 'off');
    expect(readMotionChoice(storage)).toBe('off');
    writeMotionChoice(storage, 'on');
    expect(readMotionChoice(storage)).toBe('on');
    storage.setItem('spacebar.landing-motion.v1', 'maybe');
    expect(readMotionChoice(storage)).toBeNull();
  });

  it('ไม่มีที่เก็บหรือที่เก็บใช้ไม่ได้: ถือว่ายังไม่เคยเลือก โดยไม่ทำให้หน้าพัง', () => {
    expect(readMotionChoice(null)).toBeNull();
    expect(readMotionChoice(brokenStorage)).toBeNull();
    expect(() => writeMotionChoice(null, 'off')).not.toThrow();
    expect(() => writeMotionChoice(brokenStorage, 'off')).not.toThrow();
  });
});
