import { describe, expect, it } from 'vitest';
import { rooms } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import type { Room } from '../../domain/types';
import {
  BOOKING_STEPS,
  FEATURES,
  describeCapacityRange,
  describeOpeningHours,
  describeRoomOffer,
  listHeroStats,
} from './landingCopy';

const room = (capacity: number, pricePerHour: number): Room => ({
  id: `room-${capacity}`,
  name: `R${capacity}`,
  capacity,
  pricePerHour,
  description: '',
  amenities: [],
});

describe('ตัวเลขสรุปของหน้าแรก', () => {
  it('คำนวณจากรายการห้องชุดเดียวกับหน้าจอง', () => {
    expect(listHeroStats(rooms).map((stat) => stat.value)).toEqual(['4 ห้อง', '4–16 คน', '฿200']);
  });

  it('เปลี่ยนตามข้อมูลห้อง: ราคาเริ่มต้นคือราคาต่ำสุด ไม่ขึ้นกับลำดับ', () => {
    const stats = listHeroStats([room(8, 1500), room(2, 90), room(12, 400)]);
    expect(stats.map((stat) => stat.value)).toEqual(['3 ห้อง', '2–12 คน', '฿90']);
  });

  it('ห้องทุกห้องจุเท่ากันไม่แสดงเป็นช่วง', () => {
    expect(describeCapacityRange([room(6, 100), room(6, 200)])).toBe('6 คน');
  });

  it('คำอธิบายของส่วนห้องประชุมบอกระยะเวลาจองจากกติกา', () => {
    expect(describeRoomOffer(rooms, businessRules)).toBe(
      'มี 4 ห้อง รองรับ 4–16 คน คิดราคาเป็นรายชั่วโมง จองได้ครั้งละ 1 ชม. ถึง 4 ชม.',
    );
  });
});

describe('เวลาทำการบนหน้าแรก', () => {
  it('ใช้เวลาเปิดปิดและวันหยุดประจำสัปดาห์จากกติกา', () => {
    const hours = describeOpeningHours(businessRules, '2026-12-19');
    expect(hours.hours).toBe('09:00–20:00 น.');
    expect(hours.weeklyClosure).toBe('ปิดทุกวันจันทร์');
  });

  it('แสดงวันหยุดพิเศษตั้งแต่วันนี้เป็นต้นไปเท่านั้น', () => {
    expect(describeOpeningHours(businessRules, '2026-12-19').upcomingClosures).toEqual([
      'พฤ. 31 ธ.ค. 2569 (หยุดสิ้นปี)',
      'ศ. 1 ม.ค. 2570 (หยุดวันขึ้นปีใหม่)',
    ]);
    expect(describeOpeningHours(businessRules, '2027-01-01').upcomingClosures).toEqual([
      'ศ. 1 ม.ค. 2570 (หยุดวันขึ้นปีใหม่)',
    ]);
    expect(describeOpeningHours(businessRules, '2027-01-02').upcomingClosures).toEqual([]);
  });

  it('ร้านที่ไม่มีวันหยุดประจำสัปดาห์บอกว่าเปิดทุกวัน และหยุดหลายวันเชื่อมด้วย "และ"', () => {
    expect(describeOpeningHours({ ...businessRules, closedWeekdays: [] }, '2026-12-19').weeklyClosure).toBe('เปิดทุกวัน');
    expect(describeOpeningHours({ ...businessRules, closedWeekdays: [0, 1] }, '2026-12-19').weeklyClosure).toBe(
      'ปิดทุกวันอาทิตย์ และ จันทร์',
    );
  });
});

describe('ขั้นตอนและจุดเด่นบนหน้าแรก', () => {
  it('มีสามขั้นตอนและสี่จุดเด่น หัวข้อไม่ซ้ำกัน', () => {
    expect(BOOKING_STEPS).toHaveLength(3);
    expect(FEATURES).toHaveLength(4);
    const titles = [...BOOKING_STEPS, ...FEATURES].map((item) => item.title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
