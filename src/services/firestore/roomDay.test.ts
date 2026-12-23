import { describe, expect, it } from 'vitest';
import { rooms } from '../../data/rooms';
import { createSeedBookings } from '../../data/seedBookings';
import { findConflict } from '../../domain/availability';
import { businessRules, listDurations, listStartMinutes } from '../../domain/businessRules';
import { fromShopDateTime } from '../../domain/time';
import type { Booking } from '../../domain/types';
import {
  type RoomDay,
  buildBusyPlaceholders,
  cellGridFor,
  cellsFor,
  isAnyTaken,
  parseRoomDay,
  roomDayId,
} from './roomDay';

const grid = cellGridFor(businessRules);
const NOW = fromShopDateTime({ date: '2026-12-19', minute: 14 * 60 + 50 });
const seeds = createSeedBookings(NOW, businessRules, rooms);

function daysOf(bookings: Booking[]): RoomDay[] {
  const days = new Map<string, RoomDay>();
  bookings
    .filter((booking) => booking.blocksAvailability)
    .forEach((booking) => {
      const id = roomDayId(booking.roomId, booking.date);
      const day = days.get(id) ?? { roomId: booking.roomId, date: booking.date, taken: [] };
      days.set(id, { ...day, taken: [...day.taken, ...cellsFor(booking, grid)] });
    });
  return [...days.values()];
}

describe('ช่องเวลาของตารางห้องว่าง', () => {
  it('ใช้ช่องละ 15 นาที ตามค่าที่หารเวลาทุกตัวในกติกาลงตัว', () => {
    expect(grid).toEqual({ cellMinutes: 15, bufferMinutes: 15 });
  });

  it('กันตั้งแต่เวลาเริ่มจนถึงเวลาสิ้นสุดบวกเวลาเตรียมห้อง', () => {
    expect(cellsFor({ startMinute: 600, endMinute: 660 }, grid)).toEqual(['10:00', '10:15', '10:30', '10:45', '11:00']);
  });

  it('ไม่รับช่วงเวลาที่ไม่ลงช่อง', () => {
    expect(() => cellsFor({ startMinute: 605, endMinute: 660 }, grid)).toThrow();
    expect(() => cellsFor({ startMinute: 600, endMinute: 655 }, grid)).toThrow();
    expect(() => cellsFor({ startMinute: 600, endMinute: 585 }, grid)).toThrow();
  });

  it('ตัดสินว่าขัดกันหรือไม่เหมือน findConflict ทุกคู่ของเวลาเริ่มและระยะเวลาที่จองได้', () => {
    const existing = seeds.filter((booking) => booking.blocksAvailability);
    const days = daysOf(seeds);
    let compared = 0;
    for (const day of days) {
      for (const startMinute of listStartMinutes(businessRules)) {
        for (const duration of listDurations(businessRules)) {
          const endMinute = startMinute + duration;
          if (endMinute > businessRules.closeMinute) continue;
          const conflict = findConflict({
            roomId: day.roomId,
            date: day.date,
            startMinute,
            endMinute,
            bookings: existing,
            bufferMinutes: businessRules.bufferMinutes,
          });
          expect(isAnyTaken(day, cellsFor({ startMinute, endMinute }, grid))).toBe(conflict !== null);
          compared += 1;
        }
      }
    }
    expect(compared).toBeGreaterThan(500);
  });
});

describe('parseRoomDay', () => {
  it('คืน null เมื่อไม่มีเอกสารหรือข้อมูลไม่ครบ', () => {
    expect(parseRoomDay(undefined)).toBeNull();
    expect(parseRoomDay({ roomId: 'tab', date: '2026-12-19' })).toBeNull();
    expect(parseRoomDay({ roomId: 'tab', date: '2026-12-19', taken: ['10:00', 5] })).toEqual({
      roomId: 'tab',
      date: '2026-12-19',
      taken: ['10:00'],
    });
  });
});

describe('buildBusyPlaceholders', () => {
  it('ได้ช่วงไม่ว่างครบทุกการจอง โดยไม่มีข้อมูลของผู้จอง', () => {
    const blocking = seeds.filter((booking) => booking.blocksAvailability);
    const busy = buildBusyPlaceholders(daysOf(seeds), [], grid);
    const keyOf = (booking: Booking) =>
      [booking.roomId, booking.date, booking.startMinute, booking.endMinute].join('|');
    expect(busy.map(keyOf).sort()).toEqual(blocking.map(keyOf).sort());
    busy.forEach((booking) => {
      expect(booking.customer).toEqual({ name: '', phone: '', lineName: '' });
      expect(booking.id.startsWith('busy:')).toBe(true);
      expect(booking.history).toEqual([]);
    });
  });

  it('ไม่สร้างซ้ำกับรายการที่หน้าจอนี้อ่านได้อยู่แล้ว', () => {
    const own = seeds.find((booking) => booking.id === 'SB-D0A2')!;
    const busy = buildBusyPlaceholders(daysOf(seeds), [own], grid);
    expect(busy).toHaveLength(seeds.filter((booking) => booking.blocksAvailability).length - 1);
    expect(busy.some((booking) => booking.roomId === own.roomId && booking.startMinute === own.startMinute && booking.date === own.date)).toBe(false);
  });

  it('รายการของตัวเองที่ยกเลิกแล้วไม่บังช่องที่คนอื่นจองต่อ', () => {
    const own: Booking = { ...seeds.find((booking) => booking.id === 'SB-D0A2')!, blocksAvailability: false };
    const other = daysOf([{ ...own, blocksAvailability: true }]);
    expect(buildBusyPlaceholders(other, [own], grid)).toHaveLength(1);
  });

  it('ลำดับของช่องในเอกสารไม่มีผล เพราะการจองที่มาทีหลังอาจเริ่มก่อน', () => {
    const day: RoomDay = {
      roomId: 'tab',
      date: '2026-12-20',
      taken: [
        ...cellsFor({ startMinute: 780, endMinute: 840 }, grid),
        ...cellsFor({ startMinute: 600, endMinute: 660 }, grid),
      ],
    };
    expect(buildBusyPlaceholders([day], [], grid).map(({ startMinute, endMinute }) => [startMinute, endMinute])).toEqual([
      [600, 660],
      [780, 840],
    ]);
  });
});
