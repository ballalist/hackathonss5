import { useLayoutEffect } from 'react';
import { includesLatestChange } from '../domain/bookingStatus';
import type { Booking } from '../domain/types';
import type { ApiError } from '../services/apiError';
import { useBookingData } from './BookingDataProvider';

/**
 * การเชื่อมต่อขาดหลังส่งไปแล้ว หน้าจอจึงยังไม่รู้ผล (ApiError ชนิด unconfirmed)
 * เมื่อเชื่อมต่อได้และการเปลี่ยนแปลงนั้นมาถึงหน้าจอ แปลว่าบันทึกแล้ว: เรียก onSaved เหมือนได้คำตอบตามปกติ ผู้ใช้ไม่ต้องกดซ้ำ
 */
export function useLateConfirmation(error: ApiError | null, onSaved: (booking: Booking) => void): void {
  const { bookings } = useBookingData();
  const sent = error?.unconfirmed;
  const saved = sent ? bookings.find((booking) => includesLatestChange(booking, sent)) : undefined;

  // ทำก่อนวาดจอ ไม่ให้เห็นข้อความว่าทำรายการไม่ได้แล้ว (เพราะการเปลี่ยนแปลงของตัวเอง) แวบหนึ่ง
  useLayoutEffect(() => {
    if (saved) onSaved(saved);
  }, [saved]);
}
