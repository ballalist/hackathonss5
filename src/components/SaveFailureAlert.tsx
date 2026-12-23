import type { ApiError } from '../services/apiError';
import { Alert } from './Alert';

interface SaveFailureAlertProps {
  error: ApiError | null;
  /** หัวข้อเมื่อรู้แน่ว่าไม่ได้บันทึก */
  title: string;
}

/** ข้อความหลังบันทึกไม่สำเร็จ ถ้าการเชื่อมต่อขาดจนไม่รู้ผล หัวข้อจะไม่บอกว่าไม่สำเร็จ เพราะอาจบันทึกไปแล้ว */
export function SaveFailureAlert({ error, title }: SaveFailureAlertProps) {
  if (!error) return null;
  return (
    <Alert tone="error" title={error.kind === 'unconfirmed' ? 'ยังไม่รู้ว่าบันทึกแล้วหรือไม่' : title}>
      {error.message}
    </Alert>
  );
}
