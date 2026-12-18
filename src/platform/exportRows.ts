import { useEffect, useRef } from 'react';

/** แถวหนึ่งแถวของรายการที่ส่งออก: หัวคอลัมน์ → ข้อความ */
export type ExportRow = Record<string, string>;

interface ClaudeExportDetail {
  setRows?: (selector: string, rows: ExportRow[]) => void;
}

/**
 * ผู้เปิด Claude Artifact ส่งออกหน้าเป็น Markdown ได้ ซึ่งคัดลอกจากสิ่งที่วาดอยู่บนจอ
 * รายการที่กรองหรือย่อไว้จึงได้ไม่ครบ hook นี้ส่งแถวทั้งหมดของรายการนั้นให้ตอนส่งออก
 * เมื่อรันเป็นเว็บปกติจะไม่มีเหตุการณ์ claude:export จึงไม่ทำอะไร
 */
export function useExportRows(selector: string, getRows: () => ExportRow[]): void {
  const getRowsRef = useRef(getRows);
  getRowsRef.current = getRows;

  useEffect(() => {
    function provideRows(event: Event) {
      (event as CustomEvent<ClaudeExportDetail>).detail?.setRows?.(selector, getRowsRef.current());
    }
    window.addEventListener('claude:export', provideRows);
    return () => window.removeEventListener('claude:export', provideRows);
  }, [selector]);
}
