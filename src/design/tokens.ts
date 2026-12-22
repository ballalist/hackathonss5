/**
 * ค่ากลางของงานออกแบบ SPACEBAR (design token)
 *
 * ไฟล์นี้เป็นแหล่งเดียวของสี ฟอนต์ ความโค้ง และเงา: tailwind.config.ts อ่านไปสร้างคลาสของ Tailwind
 * และ tokens.test.ts อ่านไปตรวจอัตราส่วนความต่างสีของทุกคู่สีที่หน้าจอใช้
 * โค้ดของแอปไม่ import ไฟล์นี้ (ใช้ผ่านคลาสของ Tailwind เท่านั้น) จึงไม่ถูกรวมเข้า bundle
 *
 * ที่มาของโทนสี: คำแนะนำของสกิล ui-ux-pro-max สำหรับแอปประเภท "Booking & Appointment"
 * (สไตล์ Soft UI Evolution + Flat) คือ ฟ้าปฏิทิน + เขียว "ว่าง" โดยปรับระดับความเข้มให้ผ่าน WCAG AA
 * เช่น ปุ่มหลักใช้ primary-700 แทน primary-600 เพราะตัวอักษรขาวบน primary-600 ได้เพียง 4.1:1
 */
import colors from 'tailwindcss/colors';

export const palette = {
  /** ฟ้าปฏิทิน: สีหลักของระบบ (สกิลแนะนำ #0284C7 = primary-600) */
  primary: colors.sky,
  /** เขียว "ว่าง": ปุ่มที่พาไปสู่การจอง และสถานะว่าง/สำเร็จ (สกิลแนะนำ #059669 = cta-600) */
  cta: colors.emerald,
  /** รอดำเนินการและคำเตือน */
  warn: colors.amber,
  /** ผิดพลาดและการกระทำที่ย้อนกลับไม่ได้ (สกิลแนะนำ #DC2626 = danger-600) */
  danger: colors.red,
  /** งานที่จบแล้ว (ใช้ห้องเสร็จ) ใช้ม่วงเพื่อไม่ให้ปนกับฟ้า "ยืนยันแล้ว" และเขียว "เช็กอินแล้ว" */
  done: colors.violet,
  neutral: colors.slate,
} as const;

export const surface = {
  /** พื้นของหน้า */
  canvas: '#F0F9FF',
  /** พื้นของการ์ดและช่องกรอก */
  card: '#FFFFFF',
  /** พื้นรองภายในการ์ด */
  muted: '#EFF7FB',
} as const;

export const ink = {
  /** ข้อความหลัก */
  DEFAULT: '#0F172A',
  /** ข้อความรอง (ต้องอ่านได้บนทุกพื้น จึงไม่ใช้สีที่อ่อนกว่านี้) */
  soft: '#475569',
} as const;

export const line = {
  /** เส้นแบ่งและขอบการ์ด (ของตกแต่ง) */
  DEFAULT: '#E0F0F8',
  /** ขอบของช่องกรอกและตัวเลือก ต้องต่างจากพื้นอย่างน้อย 3:1 (WCAG 1.4.11) */
  strong: '#7F8EA3',
} as const;

export const fontFamily = {
  /** Inter สำหรับตัวละตินและตัวเลข, Noto Sans Thai สำหรับอักษรไทย (เก็บไฟล์ฟอนต์ไว้ในโปรเจกต์เอง) */
  sans: ['"Inter Variable"', '"Noto Sans Thai Variable"', '"Leelawadee UI"', 'Thonburi', 'system-ui', 'sans-serif'],
};

export const borderRadius = {
  sm: '0.5rem',
  DEFAULT: '0.75rem',
  lg: '1rem',
  xl: '1.25rem',
} as const;

/** เงามีสามระดับเท่านั้น: การ์ด ส่วนที่ลอยขึ้นตอนชี้ และส่วนที่ทับหน้าจอ */
export const boxShadow = {
  card: '0 1px 2px rgb(15 23 42 / 0.04), 0 4px 14px -4px rgb(3 105 161 / 0.10)',
  raised: '0 2px 4px rgb(15 23 42 / 0.05), 0 12px 28px -8px rgb(3 105 161 / 0.18)',
  overlay: '0 24px 56px -12px rgb(15 23 42 / 0.30)',
  control: '0 1px 2px rgb(15 23 42 / 0.06)',
} as const;

const WHITE = '#FFFFFF';

export interface ColorPair {
  name: string;
  foreground: string;
  background: string;
}

/** คู่สีของข้อความที่หน้าจอใช้จริง ทุกคู่ต้องได้อย่างน้อย 4.5:1 (WCAG 1.4.3) */
export const textPairs: ColorPair[] = [
  { name: 'ข้อความหลักบนพื้นหน้า', foreground: ink.DEFAULT, background: surface.canvas },
  { name: 'ข้อความรองบนพื้นหน้า', foreground: ink.soft, background: surface.canvas },
  { name: 'ข้อความรองบนการ์ด', foreground: ink.soft, background: surface.card },
  { name: 'ข้อความรองบนพื้นรอง', foreground: ink.soft, background: surface.muted },
  { name: 'ข้อความรองบนพื้นเทาอ่อน', foreground: ink.soft, background: palette.neutral[100] },
  { name: 'ลิงก์บนการ์ด', foreground: palette.primary[700], background: surface.card },
  { name: 'ลิงก์บนพื้นหน้า', foreground: palette.primary[700], background: surface.canvas },
  { name: 'ปุ่มหลัก', foreground: WHITE, background: palette.primary[700] },
  { name: 'ปุ่มหลักตอนชี้', foreground: WHITE, background: palette.primary[800] },
  { name: 'ปุ่มจอง', foreground: WHITE, background: palette.cta[700] },
  { name: 'ปุ่มจองตอนชี้', foreground: WHITE, background: palette.cta[800] },
  { name: 'ปุ่มอันตราย', foreground: WHITE, background: palette.danger[600] },
  { name: 'ปุ่มอันตรายตอนชี้', foreground: WHITE, background: palette.danger[700] },
  { name: 'ป้ายรอยืนยันและคำเตือน', foreground: palette.warn[800], background: palette.warn[50] },
  { name: 'ป้ายรอยืนยันบนพื้นเข้ม', foreground: palette.warn[900], background: palette.warn[100] },
  { name: 'ป้ายยืนยันแล้วและข้อมูล', foreground: palette.primary[800], background: palette.primary[50] },
  { name: 'ป้ายยืนยันแล้วบนพื้นเข้ม', foreground: palette.primary[900], background: palette.primary[100] },
  { name: 'ป้ายเช็กอินแล้วและสำเร็จ', foreground: palette.cta[800], background: palette.cta[50] },
  { name: 'ป้ายเช็กอินแล้วบนพื้นเข้ม', foreground: palette.cta[900], background: palette.cta[100] },
  { name: 'ป้ายใช้ห้องเสร็จแล้ว', foreground: palette.done[800], background: palette.done[50] },
  { name: 'ป้ายใช้ห้องเสร็จแล้วบนพื้นเข้ม', foreground: palette.done[900], background: palette.done[100] },
  { name: 'ป้ายยกเลิกแล้ว', foreground: palette.neutral[600], background: palette.neutral[100] },
  { name: 'ป้ายไม่มาตามนัดและข้อผิดพลาด', foreground: palette.danger[700], background: palette.danger[50] },
  { name: 'ป้ายไม่มาตามนัดบนพื้นเข้ม', foreground: palette.danger[900], background: palette.danger[100] },
  { name: 'ข้อผิดพลาดบนการ์ด', foreground: palette.danger[700], background: surface.card },
  { name: 'คำว่าปิดบนวันที่ร้านปิด', foreground: palette.danger[700], background: palette.neutral[100] },
  { name: 'ปุ่มห้อง (keycap) และการแจ้งผล', foreground: WHITE, background: palette.neutral[900] },
  { name: 'จำนวนงานบนเมนู', foreground: palette.neutral[900], background: palette.warn[300] },
  { name: 'ข้อความรองบนแถบเข้มของหน้าแรก', foreground: palette.neutral[300], background: palette.neutral[900] },
];

/** คู่สีของขอบและกรอบโฟกัส ต้องได้อย่างน้อย 3:1 (WCAG 1.4.11) */
export const nonTextPairs: ColorPair[] = [
  { name: 'ขอบช่องกรอกบนการ์ด', foreground: line.strong, background: surface.card },
  { name: 'ขอบช่องกรอกบนพื้นหน้า', foreground: line.strong, background: surface.canvas },
  { name: 'กรอบโฟกัสบนการ์ด', foreground: palette.primary[600], background: surface.card },
  { name: 'กรอบโฟกัสบนพื้นหน้า', foreground: palette.primary[600], background: surface.canvas },
];
