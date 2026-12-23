import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { useBookingData } from '../../state/BookingDataProvider';

/** เน็ตที่หลุดแล้วกลับมาเองเร็วกว่านี้ไม่ต้องบอก แถบจะได้ไม่ขึ้นแล้วหายไปทันที */
const NOTICE_DELAY_MS = 1_500;

/**
 * แถบบอกว่าขาดการเชื่อมต่อกับฐานข้อมูล ใช้กับหน้าที่แสดงห้องว่างหรือรายการจอง
 * ข้อมูลเดิมยังอยู่บนจอให้ดูต่อได้ แต่ผู้ใช้ต้องรู้ว่าอาจไม่ล่าสุด
 */
export function ConnectionNotice() {
  const { isStale } = useBookingData();
  const [hasWaited, setHasWaited] = useState(false);

  useEffect(() => {
    if (!isStale) return undefined;
    const timer = setTimeout(() => setHasWaited(true), NOTICE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setHasWaited(false);
    };
  }, [isStale]);

  // role="status" อยู่บนหน้าตลอด โปรแกรมอ่านหน้าจอจึงประกาศข้อความที่เพิ่มเข้ามาทีหลัง
  return (
    <div role="status">
      {isStale && hasWaited && (
        <div className="clock-notice">
          <div className="clock-notice__inner">
            <Icon name="alert" />
            <p className="clock-notice__text">
              <strong>ขาดการเชื่อมต่อกับระบบจอง</strong> ข้อมูลที่เห็นอาจไม่ล่าสุด
              ระบบจะอัปเดตให้เองเมื่อเชื่อมต่อได้
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
