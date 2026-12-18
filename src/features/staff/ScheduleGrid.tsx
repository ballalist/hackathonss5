import { type CSSProperties, useEffect, useRef } from 'react';
import { Keycap } from '../../components/Keycap';
import { rooms } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import { STATUS_LABELS, getDisplayStatus } from '../../domain/bookingStatus';
import { formatDateLong, formatTime, formatTimeRange } from '../../domain/time';
import type { Booking, IsoDate, ShopDateTime } from '../../domain/types';

interface ScheduleGridProps {
  date: IsoDate;
  /** รายการของวันที่เลือก */
  bookings: Booking[];
  now: ShopDateTime;
  onOpenDetail: (bookingId: string) => void;
}

const { openMinute, closeMinute } = businessRules;
const DAY_LENGTH = closeMinute - openMinute;

function toPercent(minute: number): string {
  return `${((minute - openMinute) / DAY_LENGTH) * 100}%`;
}

/**
 * ตารางห้อง × เวลา ของหนึ่งวัน แทนหน้าสมุดจด: เห็นช่วงว่างและช่วงที่จองแล้วของทุกห้องในภาพเดียว
 * แสดงเฉพาะรายการที่ยังกันห้องอยู่ รายการที่ยกเลิกดูได้ในตารางรายการด้านล่าง
 */
export function ScheduleGrid({ date, bookings, now, onOpenDetail }: ScheduleGridProps) {
  const hours: number[] = [];
  for (let minute = openMinute; minute <= closeMinute; minute += 60) hours.push(minute);

  const showNowLine = date === now.date && now.minute >= openMinute && now.minute <= closeMinute;
  const gridStyle = { '--hour-count': DAY_LENGTH / 60 } as CSSProperties;

  // เปิดตารางของวันนี้แล้วเลื่อนให้เห็นเวลาปัจจุบัน จำเป็นบนจอแคบที่เห็นได้ทีละไม่กี่ชั่วโมง
  // ทำเฉพาะตอนเปิดหรือเปลี่ยนวัน ไม่เลื่อนซ้ำทุกนาที เพราะจะแย่งตำแหน่งที่ผู้ใช้เลื่อนไว้เอง
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = scrollerRef.current;
    const nowLine = scroller?.querySelector<HTMLElement>('.schedule__now');
    if (!scroller || !nowLine) return;
    const nowOffset = nowLine.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft;
    scroller.scrollLeft = Math.max(0, nowOffset - scroller.clientWidth * 0.45);
  }, [date, showNowLine]);

  return (
    <div
      ref={scrollerRef}
      className="schedule"
      role="region"
      aria-label={`ตารางห้อง ${formatDateLong(date)} เลื่อนซ้ายขวาเพื่อดูทั้งวัน`}
      tabIndex={0}
    >
      <div className="schedule__inner" style={gridStyle}>
        <div className="schedule__row schedule__row--head" aria-hidden="true">
          <div className="schedule__room" />
          <div className="schedule__track schedule__track--head">
            {hours.map((minute) => (
              <span key={minute} className="schedule__hour" style={{ left: toPercent(minute) }}>
                {formatTime(minute)}
              </span>
            ))}
          </div>
        </div>

        {rooms.map((room) => {
          const roomBookings = bookings.filter((booking) => booking.roomId === room.id && booking.blocksAvailability);
          return (
            <div key={room.id} className="schedule__row">
              <div className="schedule__room">
                <Keycap label={room.name} small />
                <span className="schedule__capacity">{room.capacity} คน</span>
              </div>
              <div className="schedule__track">
                {roomBookings.map((booking) => {
                  const status = getDisplayStatus(booking, now);
                  const timeRange = formatTimeRange(booking.startMinute, booking.endMinute);
                  // ชื่อที่โปรแกรมอ่านหน้าจออ่านมาจากข้อความในปุ่มเอง (ไม่ใช้ aria-label)
                  // ข้อความที่เห็นบนจอจึงอยู่ในชื่อปุ่มเสมอ สั่งงานด้วยเสียงตามที่เห็นได้ (WCAG 2.5.3)
                  return (
                    <button
                      key={booking.id}
                      type="button"
                      className={`schedule__block schedule__block--${status}`}
                      style={{
                        left: toPercent(booking.startMinute),
                        width: `${((booking.endMinute - booking.startMinute) / DAY_LENGTH) * 100}%`,
                      }}
                      onClick={() => onOpenDetail(booking.id)}
                    >
                      <span className="visually-hidden">ห้อง {room.name} </span>
                      <span className="schedule__block-label">
                        <span className="schedule__block-time">{timeRange}</span>{' '}
                        <span className="schedule__block-name">{booking.customer.name}</span>
                      </span>
                      <span className="visually-hidden"> {STATUS_LABELS[status]} เปิดรายละเอียด</span>
                    </button>
                  );
                })}
                {showNowLine && <span className="schedule__now" style={{ left: toPercent(now.minute) }} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
