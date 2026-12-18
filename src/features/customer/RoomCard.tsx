import { Button } from '../../components/Button';
import { cx } from '../../components/cx';
import { DayTimeline } from '../../components/DayTimeline';
import { Icon } from '../../components/Icon';
import { Keycap } from '../../components/Keycap';
import { businessRules } from '../../domain/businessRules';
import { formatBaht } from '../../domain/pricing';
import { formatDateShort, formatDuration, formatTime, formatTimeRange } from '../../domain/time';
import type { Booking, ConfirmedTimeSelection, MinuteOfDay } from '../../domain/types';
import type { RoomSearchResult } from '../../state/useRoomSearch';


interface RoomCardProps {
  result: RoomSearchResult;
  selection: ConfirmedTimeSelection;
  /** รายการที่กันห้องนี้อยู่ในวันที่เลือก ใช้วาดแถบเวลา */
  blockingBookings: Booking[];
  onSelect: (roomId: string) => void;
  onPickStart: (startMinute: MinuteOfDay) => void;
}

/** การ์ดห้องหนึ่งห้องในผลค้นหา: สถานะว่าง/ไม่ว่าง ราคา แถบเวลาของวัน และปุ่มเลือก */
export function RoomCard({ result, selection, blockingBookings, onSelect, onPickStart }: RoomCardProps) {
  const { room, availability, quote } = result;
  const isAvailable = availability.status === 'available';
  const endMinute = selection.startMinute + selection.durationMinutes;
  const headingId = `room-${room.id}-name`;

  const busyText =
    blockingBookings.length === 0
      ? 'ว่างทั้งวัน'
      : `ไม่ว่าง ${blockingBookings.map((booking) => formatTimeRange(booking.startMinute, booking.endMinute)).join(', ')}`;

  return (
    <article className={cx('room-card card', !isAvailable && 'room-card--unavailable')} aria-labelledby={headingId}>
      <header className="room-card__head">
        <Keycap label={room.name} />
        <div className="room-card__title">
          <h4 id={headingId}>ห้อง {room.name}</h4>
          <p className="room-card__meta">
            <Icon name="users" size={16} />
            รองรับ {room.capacity} คน · {formatBaht(room.pricePerHour)}/ชม.
          </p>
        </div>
        <span className={cx('availability', isAvailable ? 'availability--free' : 'availability--busy')}>
          <Icon name={isAvailable ? 'check' : 'x'} size={16} />
          {isAvailable ? 'ว่าง' : 'ไม่ว่าง'}
        </span>
      </header>

      <p className="room-card__description">{room.description}</p>
      <ul className="tag-list" aria-label="อุปกรณ์ในห้อง">
        {room.amenities.map((amenity) => (
          <li key={amenity} className="tag">
            {amenity}
          </li>
        ))}
      </ul>

      <DayTimeline
        rules={businessRules}
        busy={blockingBookings}
        selected={{ startMinute: selection.startMinute, endMinute, fits: isAvailable }}
        label={`ตารางเวลาห้อง ${room.name} วันที่ ${formatDateShort(selection.date)}: ${busyText}`}
      />

      {availability.status === 'available' ? (
        <footer className="room-card__foot">
          <div className="price">
            <span className="price__total">{formatBaht(quote.total)}</span>
            <span className="price__detail">
              {formatDuration(selection.durationMinutes)}
              {quote.deposit > 0 && ` · มัดจำ ${formatBaht(quote.deposit)}`}
            </span>
          </div>
          <Button variant="primary" icon="arrowRight" onClick={() => onSelect(room.id)}>
            เลือกห้อง {room.name}
          </Button>
        </footer>
      ) : (
        <footer className="room-card__foot room-card__foot--stacked">
          <p className="room-card__reason">
            <Icon name="info" size={16} />
            <span>{availability.reason.message}</span>
          </p>
          {availability.alternativeStarts.length > 0 && (
            <div className="alternatives">
              <p className="alternatives__label">
                เวลาเริ่มใกล้เคียงที่ห้องนี้ว่างในวันเดียวกัน สำหรับ {formatDuration(selection.durationMinutes)}
              </p>
              <div className="chip-row">
                {availability.alternativeStarts.map((startMinute) => (
                  <button
                    key={startMinute}
                    type="button"
                    className="chip-button"
                    onClick={() => onPickStart(startMinute)}
                    aria-label={`เปลี่ยนเวลาเริ่มเป็น ${formatTime(startMinute)} น.`}
                  >
                    {formatTime(startMinute)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </footer>
      )}
    </article>
  );
}
