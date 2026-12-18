import { type FormEvent, useState } from 'react';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { formatDateMedium, formatTime, isValidIsoDate, parseTime } from '../../domain/time';
import { toApiError } from '../../services/bookingApi';
import { useBookingData } from '../../state/BookingDataProvider';
import { useNow } from '../../state/ClockProvider';
import { demoControls, useDemoState } from '../../state/demoControls';
import { forgetAllBookings } from '../../state/rememberedBookings';
import { useToast } from '../../state/ToastProvider';

/**
 * เครื่องมือสำหรับผู้ทดสอบต้นแบบ: ตั้งเวลาร้านจำลอง จำลองเหตุขัดข้อง และล้างข้อมูลตัวอย่าง
 * ช่วยให้ทดสอบเช็กอิน ไม่มาตามนัด สถานะผิดพลาด และการกันจองซ้อนได้โดยไม่ต้องรอเวลาจริง
 */
export function DemoTools() {
  const demo = useDemoState();
  const now = useNow();
  const { resetDemoData, reload } = useBookingData();
  const showToast = useToast();

  const [dateInput, setDateInput] = useState(now.date);
  const [timeInput, setTimeInput] = useState(formatTime(now.minute));
  const [clockError, setClockError] = useState('');
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  function applySimulatedClock(event: FormEvent) {
    event.preventDefault();
    const minute = parseTime(timeInput);
    if (!isValidIsoDate(dateInput) || minute === null) {
      setClockError('เลือกวันที่และเวลาให้ครบ');
      return;
    }
    setClockError('');
    demoControls.update({ simulatedNow: { date: dateInput, minute } });
    showToast('success', `ตั้งเวลาร้านจำลองเป็น ${formatDateMedium(dateInput)} ${formatTime(minute)} น.`);
  }

  async function resetData() {
    setIsResetting(true);
    try {
      await resetDemoData();
      forgetAllBookings();
      showToast('success', 'ล้างข้อมูลและสร้างรายการตัวอย่างใหม่แล้ว');
      setIsConfirmingReset(false);
    } catch (error) {
      showToast('error', toApiError(error).message);
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <details className="demo-tools">
      <summary className="demo-tools__summary">เครื่องมือทดสอบต้นแบบ</summary>
      <div className="demo-tools__body">
        <form className="demo-tools__group" onSubmit={applySimulatedClock} noValidate>
          <h3 className="demo-tools__title">เวลาร้าน</h3>
          <p className="demo-tools__text">
            ตอนนี้ระบบใช้ {formatDateMedium(now.date)} {formatTime(now.minute)} น.
            {demo.simulatedNow ? ' (เวลาจำลอง)' : ' (เวลาจริง)'}
          </p>
          <div className="demo-tools__row">
            <Field id="demo-date" label="วันที่จำลอง">
              {(control) => (
                <input
                  {...control}
                  className="input input--compact"
                  type="date"
                  value={dateInput}
                  onChange={(event) => setDateInput(event.target.value)}
                />
              )}
            </Field>
            <Field id="demo-time" label="เวลาจำลอง" errors={clockError ? [clockError] : []}>
              {(control) => (
                <input
                  {...control}
                  className="input input--compact"
                  type="time"
                  value={timeInput}
                  onChange={(event) => setTimeInput(event.target.value)}
                />
              )}
            </Field>
          </div>
          <div className="demo-tools__row">
            <Button type="submit" size="sm">
              ใช้เวลานี้
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!demo.simulatedNow}
              onClick={() => demoControls.update({ simulatedNow: null })}
            >
              กลับไปใช้เวลาจริง
            </Button>
          </div>
        </form>

        <div className="demo-tools__group">
          <h3 className="demo-tools__title">จำลองเหตุการณ์</h3>
          <label className="checkbox-row" htmlFor="demo-fail">
            <input
              id="demo-fail"
              type="checkbox"
              checked={demo.failNextRequest}
              onChange={(event) => demoControls.update({ failNextRequest: event.target.checked })}
            />
            <span>
              ให้คำขอถัดไปล้มเหลว
              <span className="checkbox-row__hint">ทดสอบข้อความผิดพลาดและการลองใหม่ ใช้ได้หนึ่งครั้งแล้วปิดเอง</span>
            </span>
          </label>
          <label className="checkbox-row" htmlFor="demo-race">
            <input
              id="demo-race"
              type="checkbox"
              checked={demo.raceOnNextCreate}
              onChange={(event) => demoControls.update({ raceOnNextCreate: event.target.checked })}
            />
            <span>
              มีลูกค้าอีกรายจองตัดหน้าในการส่งครั้งถัดไป
              <span className="checkbox-row__hint">ทดสอบการกันจองซ้อนตอนบันทึก แม้หน้าจอยังเห็นว่าห้องว่าง</span>
            </span>
          </label>
          <div className="demo-tools__row">
            <Button size="sm" icon="refresh" onClick={() => void reload()}>
              โหลดรายการจองใหม่
            </Button>
          </div>
          <p className="demo-tools__text">
            ติ๊ก “ให้คำขอถัดไปล้มเหลว” ก่อนกดปุ่มนี้ เพื่อดูสถานะโหลดรายการไม่สำเร็จและปุ่มลองใหม่
          </p>
        </div>

        <div className="demo-tools__group">
          <h3 className="demo-tools__title">ข้อมูลตัวอย่าง</h3>
          <p className="demo-tools__text">ข้อมูลเก็บในเบราว์เซอร์นี้เท่านั้น ล้างแล้วจะได้รายการตัวอย่างชุดใหม่ตามเวลาร้านตอนนี้</p>
          {isConfirmingReset ? (
            <div className="demo-tools__row" role="group" aria-label="ยืนยันการล้างข้อมูล">
              <Button size="sm" variant="danger" loading={isResetting} onClick={() => void resetData()}>
                ยืนยันล้างข้อมูล
              </Button>
              <Button size="sm" onClick={() => setIsConfirmingReset(false)}>
                ไม่ล้าง
              </Button>
            </div>
          ) : (
            <Button size="sm" icon="refresh" onClick={() => setIsConfirmingReset(true)}>
              ล้างข้อมูลและเริ่มใหม่
            </Button>
          )}
        </div>
      </div>
    </details>
  );
}
