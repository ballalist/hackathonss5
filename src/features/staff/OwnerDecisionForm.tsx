import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import type { BookingAction } from '../../domain/bookingStatus';
import type { Booking } from '../../domain/types';
import { toApiError } from '../../services/bookingApi';
import type { ActingStaff } from '../../state/actingStaff';
import { useBookingData } from '../../state/BookingDataProvider';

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
  const [errorMessage, setErrorMessage] = useState('');

  const isWaiting = booking.needsOwnerDecision;
  const isOwner = acting.member.role === 'owner';
  const noteMissing = note.trim() === '';

  // ปุ่มส่งหายไปเมื่อฟอร์มเปลี่ยนโหมดหลังบันทึก จึงย้ายโฟกัสมาที่ข้อความผลลัพธ์ ไม่ปล่อยให้ตกไปที่ body
  useEffect(() => {
    if (savedMessage) savedRef.current?.focus();
  }, [savedMessage]);

  const savedNotice = savedMessage && <Alert ref={savedRef} tone="success" title={savedMessage} />;

  if (isWaiting && !isOwner) {
    return (
      <div className="owner-form">
        {savedNotice}
        <Alert tone="info" title="รอเจ้าของร้านตัดสิน">
          เฉพาะเจ้าของร้านที่บันทึกผลตัดสินได้ ต้นแบบนี้ทดลองได้โดยเปลี่ยน “ผู้ทำรายการ” เป็นพี่แนน
        </Alert>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setHasSubmitted(true);
    setErrorMessage('');
    setSavedMessage('');
    if (noteMissing) return;

    const action: BookingAction = isWaiting ? { type: 'owner_decide', note } : { type: 'escalate', note };
    setIsSaving(true);
    try {
      await applyAction(booking.id, action, booking.revision, acting.actor);
      setSavedMessage(isWaiting ? 'บันทึกผลตัดสินแล้ว' : 'ส่งให้เจ้าของร้านแล้ว รายการอยู่ในคิว “ต้องจัดการ”');
      setNote('');
      setHasSubmitted(false);
    } catch (error) {
      setErrorMessage(toApiError(error).message);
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
      {errorMessage && (
        <Alert tone="error" title="บันทึกไม่สำเร็จ">
          {errorMessage}
        </Alert>
      )}
      <Button type="submit" size="sm" icon="flag" loading={isSaving}>
        {isWaiting ? 'บันทึกผลตัดสิน' : 'ส่งให้เจ้าของร้าน'}
      </Button>
    </form>
  );
}
