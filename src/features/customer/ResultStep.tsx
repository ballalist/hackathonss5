import type { RefObject } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { useBookingData } from '../../state/BookingDataProvider';
import { useBookingDraft } from '../../state/BookingDraftProvider';
import { useNow } from '../../state/ClockProvider';
import { BookingStatusCard } from './BookingStatusCard';

/** ขั้นที่ 3: ผลของคำขอ แสดงสถานะล่าสุดของรายการที่เพิ่งส่ง */
export function ResultStep({ headingRef }: { headingRef: RefObject<HTMLHeadingElement> }) {
  const { draft, startOver } = useBookingDraft();
  const { bookings } = useBookingData();
  const now = useNow();
  const booking = bookings.find((item) => item.id === draft.resultBookingId);

  return (
    <section className="step step--narrow" aria-labelledby="result-step-title">
      <h2 ref={headingRef} tabIndex={-1} className="step-title" id="result-step-title">
        {booking ? 'ร้านได้รับคำขอของคุณแล้ว' : 'ไม่พบรายการที่เพิ่งส่ง'}
      </h2>

      {booking ? (
        <>
          <BookingStatusCard booking={booking} />
          <p className="prototype-note">
            ต้นแบบ: เปิดหน้า <a href="#staff">พนักงาน</a> เพื่อยืนยันหรือเช็กอิน แล้วกลับมาดูสถานะที่เปลี่ยนตาม
          </p>
        </>
      ) : (
        <Alert tone="warning" title="รายการนี้ไม่อยู่ในระบบแล้ว">
          ข้อมูลตัวอย่างอาจถูกล้าง ลองจองใหม่อีกครั้ง
        </Alert>
      )}

      <div className="result-actions">
        <a className="btn btn--secondary" href="#my-bookings">
          ดูการจองของฉัน
        </a>
        <Button variant="secondary" icon="plus" onClick={() => startOver(now)}>
          จองอีกรายการ
        </Button>
      </div>
    </section>
  );
}
