import { useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { findRoom } from '../../data/rooms';
import type { QueueEntry, QueueReason } from '../../domain/staffBoard';
import { formatDateMedium, formatTimeRange } from '../../domain/time';
import type { ShopDateTime } from '../../domain/types';
import { useExportRows } from '../../platform/exportRows';
import { toExportRow } from './bookingExport';
import { type BookingActionHandlers, BookingRowActions } from './BookingRowActions';

const REASON_LABELS: Record<QueueReason, string> = {
  overdue: 'เลยเวลา',
  held_room: 'กันห้องไว้',
  owner_decision: 'รอเจ้าของร้าน',
  new_request: 'คำขอใหม่',
};

const REASON_TONES: Record<QueueReason, string> = {
  overdue: 'danger',
  held_room: 'warn',
  owner_decision: 'info',
  new_request: 'warn',
};

const COLLAPSED_COUNT = 4;
const LIST_ID = 'attention-queue-list';

interface AttentionQueueProps extends BookingActionHandlers {
  entries: QueueEntry[];
  now: ShopDateTime;
}

/** คิวงานของพนักงาน: รายการจากทุกวันที่ต้องตัดสินใจหรือสรุปสถานะ เรียงตามความเร่งด่วน */
export function AttentionQueue({ entries, now, onAction, onOpenDetail }: AttentionQueueProps) {
  const [showAll, setShowAll] = useState(false);
  const visibleEntries = showAll ? entries : entries.slice(0, COLLAPSED_COUNT);
  const hiddenCount = entries.length - visibleEntries.length;

  // ส่งออกหน้าแล้วต้องได้คิวครบทุกรายการ แม้บนจอจะย่อไว้
  useExportRows(`#${LIST_ID}`, () =>
    entries.map(({ booking, reason, message }) => ({
      เหตุที่ต้องจัดการ: REASON_LABELS[reason],
      ...toExportRow(booking, now),
      รายละเอียด: message,
    })),
  );

  return (
    <section className="queue card" aria-labelledby="queue-title">
      <h2 className="card__title" id="queue-title">
        ต้องจัดการ
        <span className="count-pill">
          {entries.length}
          <span className="visually-hidden"> รายการ</span>
        </span>
      </h2>

      {entries.length === 0 ? (
        <p className="queue__empty">
          <Icon name="checkCircle" />
          ไม่มีรายการค้าง คำขอใหม่จากลูกค้าจะขึ้นที่นี่ทันที
        </p>
      ) : (
        <ul id={LIST_ID} className="queue__list">
          {visibleEntries.map(({ booking, reason, message }) => (
            <li key={booking.id} className="queue__item">
              <span className={`flag flag--${REASON_TONES[reason]} queue__reason`}>{REASON_LABELS[reason]}</span>
              <div className="queue__info">
                <p className="cell-main">
                  {booking.customer.name} · ห้อง {findRoom(booking.roomId)?.name ?? booking.roomId}
                </p>
                <p className="cell-sub">
                  {formatDateMedium(booking.date)} · {formatTimeRange(booking.startMinute, booking.endMinute)} น. ·{' '}
                  {booking.attendeeCount} คน · <span className="code">{booking.id}</span>
                </p>
                <p className="cell-sub">{message}</p>
              </div>
              <BookingRowActions booking={booking} now={now} onAction={onAction} onOpenDetail={onOpenDetail} />
            </li>
          ))}
        </ul>
      )}

      {(hiddenCount > 0 || showAll) && entries.length > COLLAPSED_COUNT && (
        <Button size="sm" variant="ghost" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)}>
          {showAll ? 'แสดงน้อยลง' : `แสดงอีก ${hiddenCount} รายการ`}
        </Button>
      )}
    </section>
  );
}
