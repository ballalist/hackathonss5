import { businessRules } from '../../domain/businessRules';
import { getAttentionFlag, isHeldNoShow, isOpenBooking } from '../../domain/bookingStatus';
import { isBefore } from '../../domain/time';
import type { Booking, ShopDateTime } from '../../domain/types';

type FlagTone = 'danger' | 'warn' | 'info' | 'ok' | 'muted';

interface Flag {
  tone: FlagTone;
  text: string;
}

/** ป้ายเสริมที่พนักงานต้องรู้เพิ่มจากสถานะหลัก เช่น มัดจำ เคสรอเจ้าของร้าน หรือเลยเวลา */
function listBookingFlags(booking: Booking, now: ShopDateTime): Flag[] {
  const flags: Flag[] = [];
  const attention = getAttentionFlag(booking, now, businessRules);
  if (attention) flags.push({ tone: 'danger', text: attention.message });

  if (booking.needsOwnerDecision && isOpenBooking(booking)) flags.push({ tone: 'info', text: 'รอเจ้าของร้านตัดสิน' });

  const depositApplies = booking.depositAmount > 0 && (booking.status === 'confirmed' || booking.status === 'checked_in');
  if (depositApplies) {
    flags.push(
      booking.depositReceived ? { tone: 'ok', text: 'รับมัดจำแล้ว' } : { tone: 'warn', text: 'ยังไม่ได้รับมัดจำ' },
    );
  }

  if (isHeldNoShow(booking)) {
    // หมดช่วงเวลาจองแล้วการกันห้องไม่มีผลอีก จึงไม่ต้องเตือน
    if (isBefore(now, booking.date, booking.endMinute)) flags.push({ tone: 'warn', text: 'ยังกันห้องไว้' });
  } else if (booking.status === 'no_show') {
    flags.push({ tone: 'muted', text: 'ปล่อยห้องแล้ว' });
  }
  return flags;
}

export function BookingFlags({ booking, now }: { booking: Booking; now: ShopDateTime }) {
  const flags = listBookingFlags(booking, now);
  if (flags.length === 0) return null;
  return (
    <ul className="flag-list">
      {flags.map((flag) => (
        <li key={flag.text} className={`flag flag--${flag.tone}`}>
          {flag.text}
        </li>
      ))}
    </ul>
  );
}
