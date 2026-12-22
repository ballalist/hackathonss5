import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { businessRules, shiftAt } from '../../domain/businessRules';
import type { StaffActionType } from '../../domain/bookingStatus';
import { buildStaffQueue, listBookingsOn } from '../../domain/staffBoard';
import { formatDateMedium, formatTime } from '../../domain/time';
import { useBookingData } from '../../state/BookingDataProvider';
import { useNow } from '../../state/ClockProvider';
import { staffAuth } from '../../state/services';
import type { ActingStaff } from '../../state/staffSession';
import { useToast } from '../../state/ToastProvider';
import { AttentionQueue } from './AttentionQueue';
import { BookingActionDialog } from './BookingActionDialog';
import { BookingDetailDialog } from './BookingDetailDialog';
import { ClosedNowHint } from './ClosedNowHint';
import { CreateBookingDialog } from './CreateBookingDialog';
import { DayBookings } from './DayBookings';
import { DayNavigator } from './DayNavigator';
import { RoomsNow } from './RoomsNow';
import { ScheduleGrid } from './ScheduleGrid';

type StaffDialog =
  | { kind: 'action'; bookingId: string; action: StaffActionType }
  | { kind: 'detail'; bookingId: string }
  | { kind: 'create' };

export const STAFF_TITLE_ID = 'staff-title';

const SHIFT_LABELS = { morning: 'กะเช้า', afternoon: 'กะบ่าย' } as const;

function StaffSkeleton() {
  return (
    <div role="status">
      <span className="visually-hidden">กำลังโหลดรายการจอง</span>
      {[0, 1].map((index) => (
        <div key={index} className="card skeleton-card">
          <div className="skeleton skeleton--title" />
          <div className="skeleton skeleton--bar" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line skeleton--short" />
        </div>
      ))}
    </div>
  );
}

/**
 * หน้าทำงานของพนักงานและเจ้าของร้าน: คิวงาน สถานะห้องตอนนี้ ตารางห้องรายวัน และรายการจอง
 * แสดงเมื่อเข้าสู่ระบบแล้วเท่านั้น (ดู StaffArea) ผู้ทำรายการคือบัญชีที่เข้าสู่ระบบอยู่
 */
export function StaffPage({ acting }: { acting: ActingStaff }) {
  const { bookings, loadState, loadError, reload } = useBookingData();
  const now = useNow();
  const showToast = useToast();
  const [viewDate, setViewDate] = useState(now.date);
  const [dialog, setDialog] = useState<StaffDialog | null>(null);

  // เมื่อวันเปลี่ยน (ข้ามเที่ยงคืนหรือเปลี่ยนเวลาจำลอง) ถ้ากำลังดู "วันนี้" อยู่ให้ตามไปวันใหม่
  const lastToday = useRef(now.date);
  useEffect(() => {
    const previousToday = lastToday.current;
    if (previousToday === now.date) return;
    lastToday.current = now.date;
    setViewDate((current) => (current === previousToday ? now.date : current));
  }, [now.date]);

  const queue = useMemo(() => buildStaffQueue(bookings, now, businessRules), [bookings, now]);
  const dayBookings = useMemo(() => listBookingsOn(viewDate, bookings), [viewDate, bookings]);

  const closeDialog = () => setDialog(null);
  const signOut = () => {
    staffAuth.signOut();
    showToast('success', 'ออกจากระบบแล้ว');
  };
  const handlers = {
    onAction: (bookingId: string, action: StaffActionType) => setDialog({ kind: 'action', bookingId, action }),
    onOpenDetail: (bookingId: string) => setDialog({ kind: 'detail', bookingId }),
  };
  const dialogBooking =
    dialog && dialog.kind !== 'create' ? bookings.find((booking) => booking.id === dialog.bookingId) : undefined;

  return (
    <div className="page">
      <header className="page__head staff-head">
        <div>
          <h1 className="page__title" id={STAFF_TITLE_ID} tabIndex={-1}>
            หน้าพนักงาน
          </h1>
          <p className="page__lead">
            เวลาร้าน {formatDateMedium(now.date)} {formatTime(now.minute)} น. ·{' '}
            {SHIFT_LABELS[shiftAt(now.minute, businessRules)]}
          </p>
        </div>
        <div className="staff-head__controls">
          <p className="staff-account">
            <span className="staff-account__label">ผู้ทำรายการ</span>
            <span className="staff-account__name">{acting.member.name}</span>
          </p>
          <Button icon="logOut" onClick={signOut}>
            ออกจากระบบ
          </Button>
          <Button
            className="staff-head__create"
            variant="primary"
            icon="plus"
            onClick={() => setDialog({ kind: 'create' })}
          >
            บันทึกการจองใหม่
          </Button>
        </div>
      </header>

      {loadState === 'loading' && <StaffSkeleton />}

      {loadState === 'error' && (
        <Alert
          tone="error"
          title="โหลดรายการจองไม่สำเร็จ"
          actions={
            <Button icon="refresh" onClick={() => void reload()}>
              ลองโหลดอีกครั้ง
            </Button>
          }
        >
          {loadError}
        </Alert>
      )}

      {loadState === 'ready' && (
        <>
          <ClosedNowHint now={now} />
          <AttentionQueue entries={queue} now={now} {...handlers} />
          <RoomsNow bookings={bookings} now={now} onOpenDetail={handlers.onOpenDetail} />

          <section className="day-view card" aria-labelledby="day-title">
            <DayNavigator date={viewDate} today={now.date} onChange={setViewDate} />
            <ScheduleGrid date={viewDate} bookings={dayBookings} now={now} onOpenDetail={handlers.onOpenDetail} />
            <DayBookings
              date={viewDate}
              bookings={dayBookings}
              now={now}
              onCreate={() => setDialog({ kind: 'create' })}
              {...handlers}
            />
          </section>
        </>
      )}

      {dialog?.kind === 'action' && dialogBooking && (
        <BookingActionDialog
          key={`${dialog.bookingId}-${dialog.action}`}
          booking={dialogBooking}
          action={dialog.action}
          actor={acting.actor}
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === 'detail' && dialogBooking && (
        <BookingDetailDialog
          key={dialog.bookingId}
          booking={dialogBooking}
          acting={acting}
          onClose={closeDialog}
          onRequestAction={(action) => setDialog({ kind: 'action', bookingId: dialogBooking.id, action })}
        />
      )}
      {dialog?.kind === 'create' && (
        <CreateBookingDialog
          initialDate={viewDate}
          actor={acting.actor}
          onClose={closeDialog}
          onCreated={(booking) => {
            setViewDate(booking.date);
            closeDialog();
          }}
        />
      )}
    </div>
  );
}
