import { cx } from './cx';

/** ชื่อห้องในรูปปุ่มคีย์บอร์ด (ห้องของ SPACEBAR ตั้งชื่อตามปุ่ม) */
export function Keycap({ label, small = false }: { label: string; small?: boolean }) {
  return <span className={cx('keycap', small && 'keycap--sm')}>{label}</span>;
}
