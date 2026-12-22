import { BookingSummary } from '../../components/BookingSummary';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { describeActor } from '../../data/staff';
import { CHANNEL_LABELS } from '../../domain/bookingFactory';
import { STAFF_ACTION_LABELS, type StaffActionType, getDisplayStatus, isOpenBooking } from '../../domain/bookingStatus';
import { formatBaht } from '../../domain/pricing';
import { formatTimestamp } from '../../domain/time';
import type { Booking } from '../../domain/types';
import { useNow } from '../../state/ClockProvider';
import type { ActingStaff } from '../../state/staffSession';
import { BookingFlags } from './BookingFlags';
import { STAFF_ACTION_VARIANTS, listAllowedStaffActions } from './BookingRowActions';
import { OwnerDecisionForm } from './OwnerDecisionForm';

interface BookingDetailDialogProps {
  booking: Booking;
  acting: ActingStaff;
  onClose: () => void;
  onRequestAction: (action: StaffActionType) => void;
}

function describeDeposit(booking: Booking): string {
  if (booking.depositAmount === 0) return 'ไม่มีมัดจำ';
  return `${formatBaht(booking.depositAmount)} · ${booking.depositReceived ? 'รับแล้ว' : 'ยังไม่ได้รับ'}`;
}

/** รายละเอียดเต็มของรายการจอง พร้อมประวัติว่าใครทำอะไรเมื่อไร สำหรับส่งต่องานระหว่างกะ (R02, R04) */
export function BookingDetailDialog({ booking, acting, onClose, onRequestAction }: BookingDetailDialogProps) {
  const now = useNow();
  const status = getDisplayStatus(booking, now);
  const allowedActions = listAllowedStaffActions(booking, now);

  return (
    <Modal title="รายละเอียดการจอง" size="lg" onClose={onClose}>
      <div className="detail-dialog">
        <div className="detail-dialog__head">
          <BookingSummary booking={booking} />
          <div className="detail-dialog__status">
            <StatusBadge status={status} large />
            <BookingFlags booking={booking} now={now} />
          </div>
        </div>

        <dl className="detail-list detail-list--compact">
          <div className="detail-list__row">
            <dt>ช่องทาง</dt>
            <dd>{CHANNEL_LABELS[booking.channel]}</dd>
          </div>
          {booking.customer.lineName && (
            <div className="detail-list__row">
              <dt>ชื่อ LINE</dt>
              <dd>{booking.customer.lineName}</dd>
            </div>
          )}
          <div className="detail-list__row">
            <dt>ราคารวม</dt>
            <dd>{formatBaht(booking.totalPrice)}</dd>
          </div>
          <div className="detail-list__row">
            <dt>มัดจำ</dt>
            <dd>{describeDeposit(booking)}</dd>
          </div>
          {booking.note && (
            <div className="detail-list__row">
              <dt>หมายเหตุ</dt>
              <dd>{booking.note}</dd>
            </div>
          )}
        </dl>

        {allowedActions.length > 0 && (
          <div className="detail-dialog__actions">
            {allowedActions.map((action) => (
              <Button
                key={action}
                size="sm"
                variant={STAFF_ACTION_VARIANTS[action]}
                onClick={() => onRequestAction(action)}
              >
                {STAFF_ACTION_LABELS[action]}
              </Button>
            ))}
          </div>
        )}

        {isOpenBooking(booking) && <OwnerDecisionForm booking={booking} acting={acting} />}

        <section aria-labelledby="history-title">
          <h3 className="section-title" id="history-title">
            ประวัติของรายการ
          </h3>
          <ol className="history">
            {booking.history.map((event, index) => (
              <li key={`${event.at}-${index}`} className="history__item">
                <span className="history__time">{formatTimestamp(event.at)}</span>
                <span className="history__body">
                  <span className="history__actor">{describeActor(event.actor)}</span>
                  <span>{event.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Modal>
  );
}
