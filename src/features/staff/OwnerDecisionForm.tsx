import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { SaveFailureAlert } from '../../components/SaveFailureAlert';
import type { BookingAction } from '../../domain/bookingStatus';
import type { Booking } from '../../domain/types';
import { type ApiError, toApiError } from '../../services/apiError';
import { useBookingData } from '../../state/BookingDataProvider';
import type { ActingStaff } from '../../state/staffSession';
import { useLateConfirmation } from '../../state/useLateConfirmation';

interface OwnerDecisionFormProps {
  booking: Booking;
  acting: ActingStaff;
}

/**
 * ส่วน "ไม่แน่ใจ ให้เจ้าของร้านตัดสิน" ของรายการจอง (R03)
 * พนักงานเขียนเรื่องที่ไม่แน่ใจ เจ้าของร้านเขียนผลตัดสิน ทั้งสองอย่างลงประวัติของรายการ
 *
 * ผลสำเร็จแจ้งในหน้าต่างเดียวกัน ไม่ใช้การแจ้งเตือนมุมจอ เพราะหน้าต่างยังเปิดอยู่
 * การแจ้งเตือนมุมจอจะถูกหน้าต่างบัง และโปรแกรมอ่านหน้าจอเข้าไม่ถึงสิ่งที่อยู่นอกหน้าต่าง
 */
export function OwnerDecisionForm({ booking, acting }: OwnerDecisionFormProps) {
  const { applyAction } = useBookingData();
  const [note, setNote] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const savedRef = useRef<HTMLDivElement>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);

  const isWaiting = booking.needsOwnerDecision;
  const isOwner = acting.member.role === 'owner';
  const noteMissing = note.trim() === '';

  // ปุ่มส่งหายไปเมื่อฟอร์มเปลี่ยนโหมดหลังบันทึก จึงย้ายโฟกัสมาที่ข้อความผลลัพธ์ ไม่ปล่อยให้ตกไปที่ body
  useEffect(() => {
    if (savedMessage) savedRef.current?.focus();
  }, [savedMessage]);

  const finish = (saved: Booking) => {
    setSavedMessage(
      saved.needsOwnerDecision ? 'ส่งให้เจ้าของร้านแล้ว รายการอยู่ในคิว “ต้องจัดการ”' : 'บันทึกผลตัดสินแล้ว',
    );
    setFailure(null);
    setNote('');
    setHasSubmitted(false);
  };
  useLateConfirmation(failure, finish);

  const savedNotice = savedMessage && <Alert ref={savedRef} tone="success" title={savedMessage} />;

  if (isWaiting && !isOwner) {
    return (
      <div className="owner-form">
        {savedNotice}
        <Alert tone="info" title="รอเจ้าของร้านตัดสิน">
          เฉพาะเจ้าของร้านที่บันทึกผลตัดสินได้ โดยเข้าสู่ระบบด้วยบัญชีของเจ้าของร้าน
        </Alert>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setHasSubmitted(true);
    setFailure(null);
    setSavedMessage('');
    if (noteMissing) return;

    const action: BookingAction = isWaiting ? { type: 'owner_decide', note } : { type: 'escalate', note };
    setIsSaving(true);
    try {
      finish(await applyAction(booking.id, action, booking.revision, acting.actor));
    } catch (error) {
      setFailure(toApiError(error));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="owner-form" onSubmit={handleSubmit} noValidate>
      {savedNotice}
      <Field
        id="owner-note"
        label={isWaiting ? 'ผลการตัดสินของเจ้าของร้าน' : 'ไม่แน่ใจ? ส่งให้เจ้าของร้านตัดสิน'}
        hint={isWaiting ? 'พนักงานทุกกะจะเห็นผลนี้ในประวัติ' : 'เขียนเรื่องที่ไม่แน่ใจ รายการจะขึ้นในคิวของเจ้าของร้าน'}
        errors={hasSubmitted && noteMissing ? [isWaiting ? 'ระบุผลการตัดสิน' : 'ระบุเรื่องที่ต้องการให้ตัดสิน'] : []}
      >
        {(control) => (
          <textarea
            {...control}
            className="input textarea"
            rows={2}
            maxLength={200}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>
      <SaveFailureAlert error={failure} title="บันทึกไม่สำเร็จ" />
      <Button type="submit" size="sm" icon="flag" loading={isSaving}>
        {isWaiting ? 'บันทึกผลตัดสิน' : 'ส่งให้เจ้าของร้าน'}
      </Button>
    </form>
  );
}
