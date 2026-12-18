import { cx } from '../../components/cx';
import { Keycap } from '../../components/Keycap';
import { StatusBadge } from '../../components/StatusBadge';
import { findRoom } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import { CHANNEL_LABELS } from '../../domain/bookingFactory';
import { getAttentionFlag, getDisplayStatus } from '../../domain/bookingStatus';
import { formatPhone } from '../../domain/bookingValidation';
import { formatDuration, formatTimeRange } from '../../domain/time';
import type { Booking, ShopDateTime } from '../../domain/types';
import { BookingFlags } from './BookingFlags';
import { type BookingActionHandlers, BookingRowActions } from './BookingRowActions';

interface BookingTableProps extends BookingActionHandlers {
  /** id ของตาราง ใช้อ้างถึงตารางจากภายนอก เช่น ตอนส่งออกรายการ */
  id?: string;
  bookings: Booking[];
  now: ShopDateTime;
  caption: string;
}

/**
 * ตารางรายการจองของวัน บนจอแคบแต่ละแถวจะเรียงเป็นการ์ด (CSS) จึงกำหนด role เองทุกชั้น
 * เพื่อให้โปรแกรมอ่านหน้าจอยังอ่านเป็นตารางแม้ display เปลี่ยน
 */
export function BookingTable({ id, bookings, now, caption, onAction, onOpenDetail }: BookingTableProps) {
  return (
    <table id={id} className="booking-table" role="table">
      <caption className="visually-hidden">{caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">
            เวลา
          </th>
          <th role="columnheader" scope="col">
            ห้อง
          </th>
          <th role="columnheader" scope="col">
            ลูกค้า
          </th>
          <th role="columnheader" scope="col">
            สถานะ
          </th>
          <th role="columnheader" scope="col">
            การทำงาน
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {bookings.map((booking) => {
          const room = findRoom(booking.roomId);
          const needsAttention = getAttentionFlag(booking, now, businessRules) !== null;
          return (
            <tr
              key={booking.id}
              role="row"
              className={cx('booking-table__row', needsAttention && 'booking-table__row--attention')}
            >
              <td role="cell" data-label="เวลา">
                <span className="cell-main booking-table__time">
                  {formatTimeRange(booking.startMinute, booking.endMinute)}
                </span>
                <span className="cell-sub">{formatDuration(booking.endMinute - booking.startMinute)}</span>
              </td>
              <td role="cell" data-label="ห้อง">
                <Keycap label={room?.name ?? '—'} small />
              </td>
              <td role="cell" data-label="ลูกค้า">
                <span className="cell-main">{booking.customer.name}</span>
                <span className="cell-sub">
                  {formatPhone(booking.customer.phone)} · {booking.attendeeCount} คน
                </span>
                <span className="cell-sub">
                  <span className="code">{booking.id}</span> · {CHANNEL_LABELS[booking.channel]}
                </span>
              </td>
              <td role="cell" data-label="สถานะ">
                <StatusBadge status={getDisplayStatus(booking, now)} />
                <BookingFlags booking={booking} now={now} />
              </td>
              <td role="cell" data-label="การทำงาน">
                <BookingRowActions booking={booking} now={now} onAction={onAction} onOpenDetail={onOpenDetail} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
