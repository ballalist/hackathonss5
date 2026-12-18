import { useEffect, useMemo, useState } from 'react';
import { rooms } from '../data/rooms';
import { businessRules } from '../domain/businessRules';
import {
  type RoomAvailability,
  type RuleIssue,
  evaluateRoom,
  toConfirmedSelection,
  validateAttendeeCount,
  validateTimeSelection,
} from '../domain/bookingValidation';
import { type PriceQuote, quotePrice } from '../domain/pricing';
import type { ConfirmedTimeSelection, Room, TimeSelection } from '../domain/types';
import { useBookingData } from './BookingDataProvider';
import { useNow } from './ClockProvider';

export interface RoomSearchResult {
  room: Room;
  availability: RoomAvailability;
  quote: PriceQuote;
}

export interface RoomSearch {
  /** loading = กำลังตรวจห้องว่าง, error = โหลดข้อมูลไม่ได้, invalid = ข้อมูลค้นหายังผิดกติกา */
  phase: 'loading' | 'error' | 'invalid' | 'ready';
  inputIssues: RuleIssue[];
  /** ช่วงเวลาที่ตรวจผ่านแล้ว มีค่าเมื่อ phase เป็น loading หรือ ready */
  confirmedSelection: ConfirmedTimeSelection | null;
  results: RoomSearchResult[];
  availableCount: number;
  loadError: string;
  retry: () => void;
}

const SETTLE_DELAY_MS = 350;

/** คืน true ช่วงสั้น ๆ หลังเงื่อนไขค้นหาเปลี่ยน เพื่อแสดงสถานะกำลังตรวจห้องว่าง */
function useIsSettling(queryKey: string): boolean {
  const [settledKey, setSettledKey] = useState(queryKey);
  useEffect(() => {
    if (queryKey === settledKey) return;
    const timer = window.setTimeout(() => setSettledKey(queryKey), SETTLE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [queryKey, settledKey]);
  return queryKey !== settledKey;
}

/** ห้องว่างขึ้นก่อน เรียงจากห้องที่เล็กที่สุดที่พอดีกับจำนวนคน */
function rankResults(results: RoomSearchResult[]): RoomSearchResult[] {
  const rank = (result: RoomSearchResult) => (result.availability.status === 'available' ? 0 : 1);
  return [...results].sort((a, b) => rank(a) - rank(b) || a.room.capacity - b.room.capacity);
}

/**
 * ตรวจเงื่อนไขค้นหาและสรุปสถานะของทุกห้องจากข้อมูลการจองชุดกลาง
 * ใช้ทั้งหน้าจองของลูกค้าและหน้าต่างบันทึกการจองของพนักงาน สองฝั่งจึงเห็นห้องว่างตรงกันเสมอ (R05)
 */
export function useRoomSearch(selection: TimeSelection, attendeeCount: number): RoomSearch {
  const { bookings, loadState, loadError, reload } = useBookingData();
  const now = useNow();

  const inputIssues = useMemo(
    () => [
      ...validateTimeSelection(selection, businessRules, now),
      ...validateAttendeeCount(attendeeCount, rooms),
    ],
    [selection, attendeeCount, now],
  );

  const confirmedSelection = useMemo(
    () => (inputIssues.length === 0 ? toConfirmedSelection(selection) : null),
    [inputIssues, selection],
  );

  const results = useMemo(() => {
    if (!confirmedSelection) return [];
    return rankResults(
      rooms.map((room) => ({
        room,
        availability: evaluateRoom({
          room,
          selection: confirmedSelection,
          attendeeCount,
          bookings,
          rules: businessRules,
          now,
        }),
        quote: quotePrice(room.pricePerHour, confirmedSelection.durationMinutes, businessRules),
      })),
    );
  }, [confirmedSelection, attendeeCount, bookings, now]);

  const queryKey = `${selection.date}|${selection.startMinute}|${selection.durationMinutes}|${attendeeCount}`;
  const isSettling = useIsSettling(queryKey);

  let phase: RoomSearch['phase'] = 'ready';
  if (loadState === 'error') phase = 'error';
  else if (loadState === 'loading') phase = 'loading';
  else if (!confirmedSelection) phase = 'invalid';
  else if (isSettling) phase = 'loading';

  return {
    phase,
    inputIssues,
    confirmedSelection,
    results,
    availableCount: results.filter((result) => result.availability.status === 'available').length,
    loadError,
    retry: () => void reload(),
  };
}
