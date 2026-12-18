import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { suggestDemoMoment } from '../../data/seedBookings';
import { businessRules, isOpenAt } from '../../domain/businessRules';
import { formatDateMedium, formatTime } from '../../domain/time';
import type { ShopDateTime } from '../../domain/types';
import { demoControls, useDemoState } from '../../state/demoControls';

/**
 * ตัวช่วยของต้นแบบ: เช็กอินและไม่มาตามนัดผูกกับเวลาจอง จึงลองไม่ได้เมื่อเปิดดูนอกเวลาเปิดร้าน
 * แสดงทางลัดจำลองเวลาร้านเป็นช่วงเปิดร้านที่ใกล้ที่สุด (ปรับละเอียดได้ที่เครื่องมือทดสอบท้ายหน้า)
 */
export function ClosedNowHint({ now }: { now: ShopDateTime }) {
  const { simulatedNow } = useDemoState();
  if (simulatedNow || isOpenAt(now, businessRules)) return null;

  const demoMoment = suggestDemoMoment(now, businessRules);
  const demoLabel = `${formatDateMedium(demoMoment.date)} ${formatTime(demoMoment.minute)} น.`;

  return (
    <Alert
      tone="info"
      title="ตอนนี้อยู่นอกเวลาเปิดร้าน"
      actions={
        <Button size="sm" icon="clock" onClick={() => demoControls.update({ simulatedNow: demoMoment })}>
          จำลองเวลาเป็น {demoLabel}
        </Button>
      }
    >
      เช็กอินทำได้ตั้งแต่ {businessRules.checkInOpensMinutesBefore} นาทีก่อนเวลาจอง
      และบันทึกไม่มาตามนัดทำได้เมื่อเลยเวลาเริ่ม {businessRules.noShowGraceMinutes} นาที
      ต้นแบบนี้จำลองเวลาร้านได้ เพื่อให้ลองสองอย่างนี้โดยไม่ต้องรอเวลาจริง
    </Alert>
  );
}
