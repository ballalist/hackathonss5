import { type FormEvent, useState } from 'react';
import { Alert } from '../../components/Alert';
import { BookingSummary } from '../../components/BookingSummary';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Modal } from '../../components/Modal';
import { businessRules } from '../../domain/businessRules';
import { getCustomerCancelAvailability, isDepositRefundable } from '../../domain/bookingStatus';
import { formatBaht } from '../../domain/pricing';
import { fromShopDateTime } from '../../domain/time';
import type { Booking } from '../../domain/types';
import { toApiError } from '../../services/bookingApi';
import { useBookingData } from '../../state/BookingDataProvider';
import { useNow } from '../../state/ClockProvider';
import { useToast } from '../../state/ToastProvider';

function describeRefund(booking: Booking, refundable: boolean): string {
  if (booking.depositAmount === 0 || !booking.depositReceived) {
    return 'ยังไม่ได้ชำระมัดจำ ยกเลิกได้โดยไม่มีค่าใช้จ่าย';
  }
  const deposit = formatBaht(booking.depositAmount);
  return refundable
    ? `ยกเลิกล่วงหน้าเกิน ${businessRules.freeCancelHours} ชม. ร้านคืนมัดจำ ${deposit} ให้`
    : `เหลือน้อยกว่า ${businessRules.freeCancelHours} ชม. ก่อนเวลาเริ่ม มัดจำ ${deposit} ไม่คืน`;
}

/** ลูกค้ายืนยันการยกเลิกการจองของตัวเอง พร้อมผลเรื่องมัดจำก่อนตัดสินใจ */
export function CancelBookingDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { applyAction } = useBookingData();
  const now = useNow();
  const showToast = useToast();
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const availability = getCustomerCancelAvailability(booking, now);
  const refundable = isDepositRefundable(booking, fromShopDateTime(now), businessRules);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setErrorMessage('');
    try {
      await applyAction(booking.id, { type: 'cancel', reason }, booking.revision, { kind: 'customer' });
      showToast('success', `ยกเลิกการจอง ${booking.id} แล้ว`);
      onClose();
    } catch (error) {
      setErrorMessage(toApiError(error).message);
      setIsSaving(false);
    }
  }

  return (
    <Modal title="ยกเลิกการจอง" busy={isSaving} onClose={onClose}>
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        <BookingSummary booking={booking} />

        {availability.allowed ? (
          <Alert tone={refundable || !booking.depositReceived ? 'info' : 'warning'} title="เรื่องมัดจำ">
            {describeRefund(booking, refundable)}
          </Alert>
        ) : (
          <Alert tone="warning" title="ยกเลิกเองไม่ได้แล้ว">
            {availability.reason}
          </Alert>
        )}

        <Field id="cancel-reason" label="เหตุผลที่ยกเลิก" optional hint="ช่วยให้ร้านปรับบริการได้">
          {(control) => (
            <textarea
              {...control}
              className="input textarea"
              rows={2}
              maxLength={200}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </Field>

        {errorMessage && (
          <Alert tone="error" title="ยกเลิกไม่สำเร็จ">
            {errorMessage}
          </Alert>
        )}

        <div className="dialog-actions">
          <Button disabled={isSaving} onClick={onClose}>
            ไม่ยกเลิก
          </Button>
          <Button type="submit" variant="danger" loading={isSaving} disabled={!availability.allowed}>
            ยืนยันยกเลิกการจอง
          </Button>
        </div>
      </form>
    </Modal>
  );
}
