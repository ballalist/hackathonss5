import { useState } from 'react';
import { Button } from '../../components/Button';
import { cx } from '../../components/cx';
import { keepTermsTogether } from '../../components/keepTermsTogether';
import { Keycap } from '../../components/Keycap';
import { StatusBadge } from '../../components/StatusBadge';
import { StepIndicator } from '../../components/StepIndicator';
import { findRoom } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import { getCustomerCancelAvailability, getDisplayStatus } from '../../domain/bookingStatus';
import { formatPhone } from '../../domain/bookingValidation';
import { formatBaht } from '../../domain/pricing';
import { formatDateLong, formatDuration, formatTimeRange } from '../../domain/time';
import type { Booking } from '../../domain/types';
import { useNow } from '../../state/ClockProvider';
import { CancelBookingDialog } from './CancelBookingDialog';
import { PROGRESS_STEPS, explainStatus, progressIndex } from './customerCopy';

function describeDeposit(booking: Booking): string {
  if (booking.depositAmount === 0) return 'ไม่มีมัดจำ';
  const amount = formatBaht(booking.depositAmount);
  return booking.depositReceived ? `มัดจำ ${amount} ร้านได้รับแล้ว` : `มัดจำ ${amount} ยังไม่ได้ชำระ`;
}

/**
 * การ์ดสถานะการจองของลูกค้า: รหัส สถานะปัจจุบัน ขั้นถัดไป รายละเอียด และปุ่มยกเลิก
 * อ่านข้อมูลสด จึงเปลี่ยนตามทันทีเมื่อพนักงานยืนยันหรือเช็กอิน
 */
export function BookingStatusCard({ booking }: { booking: Booking }) {
  const now = useNow();
  const [isCancelling, setIsCancelling] = useState(false);

  const room = findRoom(booking.roomId);
  const status = getDisplayStatus(booking, now);
  const explanation = explainStatus(booking, status, now, businessRules);
  const progress = progressIndex(status);
  const cancelAvailability = getCustomerCancelAvailability(booking, now);
  const headingId = `booking-${booking.id}-heading`;

  return (
    <article className={cx('status-card card', `status-card--${status}`)} aria-labelledby={headingId}>
      <header className="status-card__head">
        <div>
          <p className="status-card__code-label">รหัสการจอง</p>
          <p className="status-card__code code">{booking.id}</p>
        </div>
        <StatusBadge status={status} large />
      </header>

      <div className="status-card__message" aria-live="polite">
        <h3 id={headingId} className="status-card__headline">
          {keepTermsTogether(explanation.headline)}
        </h3>
        <p>{keepTermsTogether(explanation.nextStep)}</p>
      </div>

      {progress !== null && (
        <StepIndicator steps={PROGRESS_STEPS} current={progress} label={`ความคืบหน้าของการจอง ${booking.id}`} />
      )}

      <dl className="detail-list">
        <div className="detail-list__row">
          <dt>ห้อง</dt>
          <dd className="detail-list__room">
            <Keycap label={room?.name ?? '—'} small />
            <span>
              ห้อง {room?.name ?? booking.roomId}
              {room && ` (รองรับ ${room.capacity} คน)`}
            </span>
          </dd>
        </div>
        <div className="detail-list__row">
          <dt>วันและเวลา</dt>
          <dd>
            {formatDateLong(booking.date)}
            <br />
            {formatTimeRange(booking.startMinute, booking.endMinute)} น. (
            {formatDuration(booking.endMinute - booking.startMinute)})
          </dd>
        </div>
        <div className="detail-list__row">
          <dt>จำนวนคน</dt>
          <dd>{booking.attendeeCount} คน</dd>
        </div>
        <div className="detail-list__row">
          <dt>ผู้จอง</dt>
          <dd>
            {booking.customer.name} · <span className="nowrap">{formatPhone(booking.customer.phone)}</span>
          </dd>
        </div>
        <div className="detail-list__row">
          <dt>ราคา</dt>
          <dd>
            <strong>{formatBaht(booking.totalPrice)}</strong> · {describeDeposit(booking)}
          </dd>
        </div>
        {booking.note && (
          <div className="detail-list__row">
            <dt>หมายเหตุ</dt>
            <dd>{booking.note}</dd>
          </div>
        )}
      </dl>

      {(status === 'pending' || status === 'confirmed') && (
        <footer className="status-card__foot">
          {cancelAvailability.allowed ? (
            <Button variant="secondary" icon="ban" onClick={() => setIsCancelling(true)}>
              ยกเลิกการจองนี้
            </Button>
          ) : (
            <p className="status-card__foot-note">{cancelAvailability.reason}</p>
          )}
        </footer>
      )}

      {isCancelling && <CancelBookingDialog booking={booking} onClose={() => setIsCancelling(false)} />}
    </article>
  );
}
