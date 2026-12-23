import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * ย้ายโฟกัสไปที่กล่องข้อความแจ้งของฟอร์ม (หน้าจอเลื่อนตามไปด้วย ผู้ใช้มือถือจึงเห็นข้อความที่อยู่เหนือปุ่มส่ง)
 *
 * กล่องที่ยังว่างถูกซ่อนไว้และรับโฟกัสไม่ได้ จึงต้องรอให้ข้อความขึ้นบนจอก่อน
 * เรียก focusFeedback พร้อมกับ setState ที่ทำให้ข้อความขึ้น โฟกัสจะย้ายหลัง React วาดข้อความนั้นเสร็จ
 */
export function useFeedbackFocus() {
  const feedbackRef = useRef<HTMLDivElement>(null);
  const [requestCount, setRequestCount] = useState(0);

  useEffect(() => {
    if (requestCount > 0) feedbackRef.current?.focus();
  }, [requestCount]);

  const focusFeedback = useCallback(() => setRequestCount((count) => count + 1), []);
  return { feedbackRef, focusFeedback };
}
