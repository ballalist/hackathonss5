import { cx } from '../../components/cx';
import { Icon, type IconName } from '../../components/Icon';
import { Keycap } from '../../components/Keycap';
import { rooms } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import { type RoomNow, describeRoomNow } from '../../domain/staffBoard';
import { formatTime } from '../../domain/time';
import type { Booking, ShopDateTime } from '../../domain/types';

const STATE_ICONS: Record<RoomNow['state'], IconName> = { free: 'check', busy: 'x', closed: 'clock' };
const STATE_LABELS: Record<RoomNow['state'], string> = { free: 'ว่าง', busy: 'ไม่ว่าง', closed: 'ร้านปิด' };

/** สถานะนี้คงอยู่ถึงเมื่อไร ห้องว่างบอกเวลาเริ่มของรายการถัดไป เพราะการจองใหม่ต้องจบก่อนนั้นตามเวลาเตรียมห้อง */
function describeUntil(state: RoomNow): string {
  switch (state.state) {
    case 'closed':
      return 'นอกเวลาเปิดร้าน';
    case 'busy':
      return `ถึง ${formatTime(state.until)} น.`;
    case 'free':
      return state.nextStart === null
        ? `ถึงปิดร้าน ${formatTime(businessRules.closeMinute)} น.`
        : `รายการถัดไป ${formatTime(state.nextStart)} น.`;
  }
}

interface RoomsNowProps {
  bookings: Booking[];
  now: ShopDateTime;
  onOpenDetail: (bookingId: string) => void;
}

/** สถานะของทุกห้องในนาทีนี้ ให้ตอบลูกค้าที่ทักมาได้ทันทีว่าห้องไหนว่าง (R05) */
export function RoomsNow({ bookings, now, onOpenDetail }: RoomsNowProps) {
  return (
    <section className="rooms-now" aria-labelledby="rooms-now-title">
      <h2 className="section-title" id="rooms-now-title">
        ห้องตอนนี้ <span className="section-title__meta">{formatTime(now.minute)} น.</span>
      </h2>
      <ul className="rooms-now__list">
        {rooms.map((room) => {
          const state = describeRoomNow(room.id, bookings, now, businessRules);
          return (
            <li key={room.id} className={cx('room-now card', `room-now--${state.state}`)}>
              <Keycap label={room.name} small />
              <div className="room-now__text">
                <p className="room-now__state">
                  <Icon name={STATE_ICONS[state.state]} size={16} />
                  {STATE_LABELS[state.state]}
                </p>
                <p className="cell-sub">
                  {describeUntil(state)}
                  {state.state === 'busy' && ` · ${state.booking.customer.name}`}
                </p>
                {/* ลิงก์อยู่ใต้ข้อความ ไม่วางข้าง ๆ: การ์ดแคบบนมือถือจึงไม่บีบข้อความจนอ่านไม่ได้ */}
                {state.state === 'busy' && (
                  <button
                    type="button"
                    className="link-button room-now__link"
                    aria-label={`ดูรายการ ${state.booking.id} ของห้อง ${room.name}`}
                    onClick={() => onOpenDetail(state.booking.id)}
                  >
                    ดูรายการ
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
