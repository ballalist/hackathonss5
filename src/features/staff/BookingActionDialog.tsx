import { type FormEvent, useState } from 'react';
import { Alert } from '../../components/Alert';
import { BookingSummary } from '../../components/BookingSummary';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Modal } from '../../components/Modal';
import { SaveFailureAlert } from '../../components/SaveFailureAlert';
import { businessRules } from '../../domain/businessRules';
import {
  type BookingAction,
  type StaffActionType,
  getStaffActionAvailability,
  isDepositRefundable,
  isHeldNoShow,
} from '../../domain/bookingStatus';
import { formatBaht } from '../../domain/pricing';
import { formatTime, fromShopDateTime, isBefore } from '../../domain/time';
import type { Actor, Booking } from '../../domain/types';
import { type ApiError, toApiError } from '../../services/apiError';
import { useBookingData } from '../../state/BookingDataProvider';
import { useNow } from '../../state/ClockProvider';
import { useToast } from '../../state/ToastProvider';
import { useLateConfirmation } from '../../state/useLateConfirmation';

interface DialogCopy {
  title: string;
  submit: string;
  done: string;
  textLabel: string;
  textHint: string;
}

const COPY: Record<StaffActionType, DialogCopy> = {
  confirm: {
    title: 'ยืนยันการจอง',
    submit: 'ยืนยันการจอง',
    done: 'ยืนยันแล้ว',
    textLabel: 'บันทึกเพิ่มเติม',
    textHint: 'เช่น แจ้งลูกค้าทาง LINE แล้ว',
  },
  check_in: {
    title: 'เช็กอินลูกค้า',
    submit: 'เช็กอิน',
    done: 'เช็กอินแล้ว',
    textLabel: 'บันทึกเพิ่มเติม',
    textHint: 'เช่น มาก่อนเวลา หรือขออุปกรณ์เพิ่ม',
  },
  cancel: {
    title: 'ยกเลิกการจอง',
    submit: 'ยกเลิกการจองนี้',
    done: 'ยกเลิกแล้ว ห้องกลับมาว่าง',
    textLabel: 'เหตุผลที่ยกเลิก',
    textHint: 'กะถัดไปจะเห็นเหตุผลนี้ในประวัติของรายการ',
  },
  no_show: {
    title: 'บันทึกไม่มาตามนัด',
    submit: 'บันทึกไม่มาตามนัด',
    done: 'บันทึกไม่มาตามนัดแล้ว',
    textLabel: 'บันทึกเพิ่มเติม',
    textHint: 'เช่น โทรแล้วไม่รับสาย',
  },
  release_room: {
    title: 'ปล่อยห้องให้จองได้',
    submit: 'ปล่อยห้อง',
    done: 'ปล่อยห้องแล้ว ช่วงเวลานี้กลับมาว่าง',
    textLabel: 'บันทึกเพิ่มเติม',
    textHint: 'เช่น ลูกค้าแจ้งว่าไม่มาแล้ว',
  },
};

const DANGER_ACTIONS: ReadonlySet<StaffActionType> = new Set<StaffActionType>(['cancel', 'no_show']);

interface BookingActionDialogProps {
  booking: Booking;
  action: StaffActionType;
  actor: Actor;
  onClose: () => void;
}

/** หน้าต่างยืนยันก่อนเปลี่ยนสถานะรายการจอง: ยืนยัน เช็กอิน ยกเลิก ไม่มาตามนัด หรือปล่อยห้องที่กันไว้ */
export function BookingActionDialog({ booking, action, actor, onClose }: BookingActionDialogProps) {
  const { applyAction } = useBookingData();
  const now = useNow();
  const showToast = useToast();
  const copy = COPY[action];

  const [text, setText] = useState('');
  const [depositReceived, setDepositReceived] = useState(booking.depositReceived);
  const [releaseRoom, setReleaseRoom] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);

  // booking เป็นข้อมูลสด ถ้าอีกกะเพิ่งเปลี่ยนสถานะไป ปุ่มบันทึกจะถูกปิดพร้อมเหตุผล
  const availability = getStaffActionAvailability(booking, action, now, businessRules);
  const reasonMissing = action === 'cancel' && text.trim() === '';
  const hasDeposit = booking.depositAmount > 0;
  const deposit = formatBaht(booking.depositAmount);
  // เมื่อหมดช่วงเวลาจองแล้วไม่มีเวลาเหลือให้กันห้อง จึงไม่ต้องถามและปล่อยห้องเสมอ
  const hasTimeLeft = isBefore(now, booking.date, booking.endMinute);

  function buildAction(): BookingAction {
    switch (action) {
      case 'confirm':
        return { type: 'confirm', depositReceived: hasDeposit && depositReceived, note: text };
      case 'check_in':
        return { type: 'check_in', note: text };
      case 'cancel':
        return { type: 'cancel', reason: text };
      case 'no_show':
        return { type: 'no_show', note: text, releaseRoom: releaseRoom || !hasTimeLeft };
      case 'release_room':
        return { type: 'release_room', note: text };
    }
  }

  const finish = () => {
    showToast('success', `${booking.id}: ${copy.done}`);
    onClose();
  };
  useLateConfirmation(failure, finish);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setHasSubmitted(true);
    setFailure(null);
    if (reasonMissing) {
      document.getElementById('action-text')?.focus();
      return;
    }

    setIsSaving(true);
    try {
      await applyAction(booking.id, buildAction(), booking.revision, actor);
      finish();
    } catch (error) {
      setFailure(toApiError(error));
      setIsSaving(false);
    }
  }

  return (
    <Modal title={copy.title} busy={isSaving} onClose={onClose}>
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        <BookingSummary booking={booking} />

        {!availability.allowed && (
          <Alert tone="warning" title="ทำรายการนี้ไม่ได้แล้ว">
            {availability.reason}
          </Alert>
        )}

        {action === 'confirm' && booking.needsOwnerDecision && (
          <Alert tone="info" title="รายการนี้รอเจ้าของร้านตัดสินอยู่">
            ดูเรื่องที่ส่งไว้ในรายละเอียดของรายการก่อนยืนยัน
          </Alert>
        )}

        {action === 'confirm' && hasDeposit && (
          <label className="checkbox-row" htmlFor="action-deposit">
            <input
              id="action-deposit"
              type="checkbox"
              checked={depositReceived}
              onChange={(event) => setDepositReceived(event.target.checked)}
            />
            <span>
              ได้รับมัดจำ {deposit} แล้ว
              <span className="checkbox-row__hint">ถ้ายังไม่ได้รับ ยืนยันได้ และรายการจะมีป้าย “ยังไม่ได้รับมัดจำ”</span>
            </span>
          </label>
        )}

        {action === 'check_in' && isHeldNoShow(booking) && (
          <Alert tone="info" title="รายการนี้ถูกบันทึกว่าไม่มาตามนัดไว้ก่อนแล้ว">
            ร้านยังกันห้องไว้ เช็กอินแล้วสถานะจะเปลี่ยนเป็น “เช็กอินแล้ว” และประวัติจะบันทึกว่าลูกค้ามาถึงภายหลัง
          </Alert>
        )}

        {action === 'release_room' && (
          <Alert tone="info" title={`ห้องจะกลับมาว่างถึง ${formatTime(booking.endMinute)} น.`}>
            สถานะยังเป็น “ไม่มาตามนัด” หลังปล่อยห้องแล้วเช็กอินรายการนี้ไม่ได้อีก ถ้าลูกค้ามาถึงให้บันทึกเป็นการจองใหม่
          </Alert>
        )}

        {action === 'check_in' && hasDeposit && !booking.depositReceived && (
          <Alert tone="warning" title={`ยังไม่ได้รับมัดจำ ${deposit}`}>
            ยอดรวมของรายการนี้ {formatBaht(booking.totalPrice)}
          </Alert>
        )}

        {action === 'cancel' && hasDeposit && booking.depositReceived && (
          <Alert tone="info" title={`ลูกค้าชำระมัดจำ ${deposit} แล้ว`}>
            {isDepositRefundable(booking, fromShopDateTime(now), businessRules)
              ? `ถ้าลูกค้าเป็นฝ่ายขอยกเลิก: ยังเกิน ${businessRules.freeCancelHours} ชม. ก่อนเวลาเริ่ม ตามกติกาคืนมัดจำ`
              : `ถ้าลูกค้าเป็นฝ่ายขอยกเลิก: เหลือน้อยกว่า ${businessRules.freeCancelHours} ชม. ตามกติกาไม่คืนมัดจำ`}
          </Alert>
        )}

        {action === 'no_show' && hasTimeLeft && (
          <fieldset className="fieldset">
            <legend className="field__label">ห้องในช่วงเวลาที่เหลือ</legend>
            <label className="radio-row">
              <input
                type="radio"
                name="release-room"
                checked={!releaseRoom}
                onChange={() => setReleaseRoom(false)}
              />
              <span>
                ยังกันห้องไว้
                <span className="checkbox-row__hint">
                  ใช้เมื่อลูกค้าอาจมาช้า ห้องยังจองทับไม่ได้ และรายการจะอยู่ในคิว “ต้องจัดการ” จนกว่าจะเช็กอินหรือปล่อยห้อง
                </span>
              </span>
            </label>
            <label className="radio-row">
              <input type="radio" name="release-room" checked={releaseRoom} onChange={() => setReleaseRoom(true)} />
              <span>
                ปล่อยห้องให้จองได้
                <span className="checkbox-row__hint">ช่วงเวลานี้กลับมาว่างทันทีทั้งฝั่งลูกค้าและพนักงาน</span>
              </span>
            </label>
          </fieldset>
        )}

        <Field
          id="action-text"
          label={copy.textLabel}
          hint={copy.textHint}
          optional={action !== 'cancel'}
          errors={hasSubmitted && reasonMissing ? ['ระบุเหตุผลที่ยกเลิก'] : []}
        >
          {(control) => (
            <textarea
              {...control}
              className="input textarea"
              rows={2}
              maxLength={200}
              required={action === 'cancel'}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </Field>

        <SaveFailureAlert error={failure} title="บันทึกไม่สำเร็จ" />

        <div className="dialog-actions">
          <Button disabled={isSaving} onClick={onClose}>
            {action === 'cancel' ? 'ไม่ยกเลิก' : 'ปิด'}
          </Button>
          <Button
            type="submit"
            variant={DANGER_ACTIONS.has(action) ? 'danger' : 'primary'}
            loading={isSaving}
            disabled={!availability.allowed}
          >
            {copy.submit}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
