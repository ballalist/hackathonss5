import { Button } from '../../components/Button';
import { businessRules } from '../../domain/businessRules';
import {
  STAFF_ACTION_LABELS,
  STAFF_ACTION_ORDER,
  type StaffActionType,
  getStaffActionAvailability,
} from '../../domain/bookingStatus';
import type { Booking, ShopDateTime } from '../../domain/types';

/** ปุ่มที่พารายการไปขั้นถัดไปเป็นปุ่มหลัก ที่เหลือเป็นปุ่มรอง ใช้ร่วมกับหน้าต่างรายละเอียด */
export const STAFF_ACTION_VARIANTS: Record<StaffActionType, 'primary' | 'secondary'> = {
  confirm: 'primary',
  check_in: 'primary',
  release_room: 'secondary',
  no_show: 'secondary',
  cancel: 'secondary',
};

/** การทำงานที่พนักงานทำกับรายการนี้ได้ตอนนี้ เรียงตามขั้นของงาน */
export function listAllowedStaffActions(booking: Booking, now: ShopDateTime): StaffActionType[] {
  return STAFF_ACTION_ORDER.filter((action) => getStaffActionAvailability(booking, action, now, businessRules).allowed);
}

export interface BookingActionHandlers {
  onAction: (bookingId: string, action: StaffActionType) => void;
  onOpenDetail: (bookingId: string) => void;
}

interface BookingRowActionsProps extends BookingActionHandlers {
  booking: Booking;
  now: ShopDateTime;
}

/** ขั้นถัดไปตามปกติของแต่ละสถานะ ใช้บอกเหตุผลเมื่อขั้นนั้นยังทำไม่ได้เพราะเวลา */
const NEXT_STEP: Partial<Record<Booking['status'], StaffActionType>> = {
  pending: 'confirm',
  confirmed: 'check_in',
};

/**
 * ปุ่มการทำงานของรายการจองหนึ่งรายการ แสดงเฉพาะสิ่งที่ทำได้ตอนนี้
 * ถ้าขั้นถัดไปยังทำไม่ได้เพราะเวลา จะบอกเหตุผลแทนการแสดงปุ่มที่กดไม่ได้
 */
export function BookingRowActions({ booking, now, onAction, onOpenDetail }: BookingRowActionsProps) {
  const allowedActions = listAllowedStaffActions(booking, now);
  const nextStep = NEXT_STEP[booking.status];
  const waitingHint = nextStep ? getStaffActionAvailability(booking, nextStep, now, businessRules).reason : '';

  return (
    // data-focus-group: เมื่อปุ่มที่เปิดหน้าต่างหายไปหลังสถานะเปลี่ยน Modal จะคืนโฟกัสให้ปุ่มรายละเอียดของแถวเดิม
    <div className="row-actions" data-focus-group={`booking-${booking.id}`}>
      <div className="row-actions__buttons">
        {allowedActions.map((action) => (
          <Button
            key={action}
            size="sm"
            variant={STAFF_ACTION_VARIANTS[action]}
            aria-label={`${STAFF_ACTION_LABELS[action]} ${booking.id}`}
            onClick={() => onAction(booking.id, action)}
          >
            {STAFF_ACTION_LABELS[action]}
          </Button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          aria-label={`รายละเอียด ${booking.id}`}
          data-focus-fallback
          onClick={() => onOpenDetail(booking.id)}
        >
          รายละเอียด
        </Button>
      </div>
      {waitingHint && <p className="row-actions__hint">{waitingHint}</p>}
    </div>
  );
}
