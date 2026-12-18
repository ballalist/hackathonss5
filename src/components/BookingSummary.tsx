import { findRoom } from '../data/rooms';
import { formatPhone } from '../domain/bookingValidation';
import { formatDateMedium, formatTimeRange } from '../domain/time';
import type { Booking } from '../domain/types';
import { Keycap } from './Keycap';

/** สรุปรายการจองแบบย่อ ใช้หัวหน้าต่างยืนยันการกระทำ เพื่อให้เห็นว่ากำลังทำกับรายการไหน */
export function BookingSummary({ booking }: { booking: Booking }) {
  const room = findRoom(booking.roomId);
  return (
    <div className="booking-summary">
      <Keycap label={room?.name ?? '—'} small />
      <div className="booking-summary__text">
        <p className="booking-summary__title">
          <span className="code">{booking.id}</span> · ห้อง {room?.name ?? booking.roomId}
        </p>
        <p className="booking-summary__meta">
          {formatDateMedium(booking.date)} · {formatTimeRange(booking.startMinute, booking.endMinute)} น. ·{' '}
          {booking.attendeeCount} คน
        </p>
        <p className="booking-summary__meta">
          {booking.customer.name} · {formatPhone(booking.customer.phone)}
        </p>
      </div>
    </div>
  );
}
