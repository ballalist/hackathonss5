import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { rooms } from '../../data/rooms';
import { createSeedBookings } from '../../data/seedBookings';
import { businessRules } from '../../domain/businessRules';
import {
  createSandboxSpace,
  fromBookingDoc,
  isSandboxSpace,
  lookupIdFor,
  staffKeyFor,
  staffKeyHashFor,
  toBookingDoc,
  toBookingUpdate,
} from './bookingDoc';
import { sha256Hex } from './sha256';

const seeds = createSeedBookings(Date.UTC(2026, 11, 19, 7, 50), businessRules, rooms);
const nodeSha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

describe('sha256Hex', () => {
  it('ได้ค่าเดียวกับ Node ทุกความยาวรอบขอบของบล็อก และข้อความภาษาไทย', () => {
    for (let length = 0; length <= 130; length += 1) {
      const text = 'x'.repeat(length);
      expect(sha256Hex(text)).toBe(nodeSha256(text));
    }
    expect(sha256Hex('ห้องประชุม SPACEBAR')).toBe(nodeSha256('ห้องประชุม SPACEBAR'));
  });
});

describe('ชื่อพื้นที่ข้อมูล', () => {
  it('พื้นที่ทดลองที่สร้างใหม่ผ่านรูปแบบที่กติกาของฐานข้อมูลรับ และไม่ซ้ำกัน', () => {
    const names = Array.from({ length: 50 }, createSandboxSpace);
    names.forEach((name) => expect(isSandboxSpace(name)).toBe(true));
    expect(new Set(names).size).toBe(names.length);
  });

  it('ข้อมูลจริงของร้านและชื่อแปลกปลอมไม่ใช่พื้นที่ทดลอง', () => {
    ['main', 'demo-', 'demo-ABCDEFGHIJKLMNOPQRST', `x${createSandboxSpace()}`, `${createSandboxSpace()}/a`].forEach((name) =>
      expect(isSandboxSpace(name)).toBe(false),
    );
  });
});

describe('ค่าที่คำนวณให้ตรงกับ firestore.rules', () => {
  it('ทางเข้าของการค้นหาขึ้นกับพื้นที่ รหัส และเบอร์โทรครบทั้งสามค่า', () => {
    const base = lookupIdFor('main', 'SB-ABCD', '0800000000');
    expect(base).toBe(nodeSha256('main|SB-ABCD|0800000000'));
    expect(lookupIdFor('main', 'SB-ABCE', '0800000000')).not.toBe(base);
    expect(lookupIdFor('main', 'SB-ABCD', '0800000001')).not.toBe(base);
    expect(lookupIdFor(createSandboxSpace(), 'SB-ABCD', '0800000000')).not.toBe(base);
  });

  it('ฐานข้อมูลเก็บ hash ของตัวพิสูจน์ ไม่ใช่ตัวพิสูจน์ที่หน้าเว็บส่ง', () => {
    expect(staffKeyHashFor('someone', 'secret')).toBe(nodeSha256(staffKeyFor('someone', 'secret')));
    expect(staffKeyFor('someone', 'secret')).not.toContain('secret');
  });
});

describe('แปลงรายการจองกับเอกสาร', () => {
  it('แปลงไปกลับแล้วได้รายการเดิมทุกช่อง', () => {
    seeds.forEach((booking) => {
      expect(fromBookingDoc(toBookingDoc(booking, { space: 'main', ownerUid: 'u1' }))).toEqual(booking);
    });
  });

  it('เก็บว่าใครเป็นเจ้าของและทางเข้าของการค้นหา', () => {
    const data = toBookingDoc(seeds[0], { space: 'main', ownerUid: 'u1' });
    expect(data.ownerUid).toBe('u1');
    expect(data.lookupId).toBe(lookupIdFor('main', seeds[0].id, seeds[0].customer.phone));
  });

  it('การเปลี่ยนสถานะไม่ส่งช่องที่แก้ไม่ได้ เช่น ราคาหรือชื่อผู้จอง', () => {
    expect(Object.keys(toBookingUpdate(seeds[0])).sort()).toEqual([
      'blocksAvailability',
      'depositReceived',
      'history',
      'needsOwnerDecision',
      'revision',
      'status',
      'updatedAt',
    ]);
  });

  it('เอกสารที่ไม่ครบไม่ทำให้หน้าพัง', () => {
    [undefined, null, 'x', {}, { code: 'SB-ABCD' }].forEach((data) => expect(fromBookingDoc(data)).toBeNull());
    const partial = fromBookingDoc({
      code: 'SB-ABCD',
      roomId: 'tab',
      date: '2026-12-19',
      startMinute: 600,
      endMinute: 660,
      revision: 1,
      history: [{ at: 1, type: 'created' }, 'เสีย'],
    });
    expect(partial?.customer).toEqual({ name: '', phone: '', lineName: '' });
    expect(partial?.history).toEqual([{ at: 1, actor: { kind: 'customer' }, type: 'created', detail: '' }]);
  });
});
