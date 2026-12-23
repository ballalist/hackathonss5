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

/** ชั้นสีโปร่งแสงหนึ่งชั้น: สีและความทึบ (0 ถึง 1) */
export interface ColorLayer {
  color: string;
  alpha: number;
}

function channelsOf(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** ค่าของชั้นสีสำหรับใช้ใน CSS เช่น rgb(2 6 23 / 0.72) */
export function layerCss({ color, alpha }: ColorLayer): string {
  return `rgb(${channelsOf(color).join(' ')} / ${alpha})`;
}

/** สีที่เห็นจริงเมื่อวางชั้นสีโปร่งแสงทับพื้นทึบ (ผสมใน sRGB แบบเดียวกับที่เบราว์เซอร์ผสม) */
export function blend({ color, alpha }: ColorLayer, background: string): string {
  const top = channelsOf(color);
  const mixed = channelsOf(background).map((channel, index) => Math.round(top[index] * alpha + channel * (1 - alpha)));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * สีที่ได้เมื่อเบราว์เซอร์เร่งความสดของสีพื้นหลังด้วย backdrop-filter: saturate(amount)
 * ใช้เมทริกซ์ตามข้อกำหนด Filter Effects ของ W3C (คำนวณใน sRGB และตัดค่าที่เกินช่วง)
 */
export function saturate(hex: string, amount: number): string {
  const [red, green, blue] = channelsOf(hex);
  const luma = 0.213 * red + 0.715 * green + 0.072 * blue;
  const boosted = [red, green, blue].map((channel) => {
    const value = Math.round(luma + (channel - luma) * amount);
    return Math.min(255, Math.max(0, value));
  });
  return `#${boosted.map((channel) => channel.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * แผ่นกระจกรมควันบนภาพถ่าย: ส่วนแรกและแถบปิดท้ายของหน้าแรก แถบนำทางที่ลอยอยู่เหนือเนื้อหา และป้ายบนภาพ
 *
 * ภาพพื้นหลังมีทั้งส่วนที่สว่างและมืด และยังเคลื่อนไหว ข้อความจึงไม่วางบนภาพตรง ๆ
 * ทุกข้อความอยู่บนแผ่นกระจกที่มีชั้นสีเข้ม (tint) ซึ่งทึบพอให้อ่านได้แม้ภาพข้างหลังจะขาวล้วน
 * คู่สีใน textPairs ด้านล่างคำนวณจากกรณีแย่ที่สุดนั้น และ tailwind.config.ts ใช้ค่าชุดเดียวกันนี้สร้างคลาส
 */
export const glass = {
  /** ชั้นสีเข้มของแผ่นกระจก */
  tint: { color: colors.slate[950], alpha: 0.72 },
  /** พื้นของป้ายและปุ่มรองที่วางซ้อนบนแผ่นกระจกอีกชั้น */
  fill: { color: WHITE, alpha: 0.1 },
  fillHover: { color: WHITE, alpha: 0.16 },
  /** เส้นขอบของแผ่นกระจก (ของตกแต่ง) */
  line: { color: WHITE, alpha: 0.2 },
  /** แสงที่กวาดผ่านปุ่มจองของส่วนแรก */
  sheen: { color: WHITE, alpha: 0.08 },
  /** แสงสะท้อนที่มุมบนซ้ายของแผ่นกระจก (ค่าสูงสุดของการไล่สี) */
  reflection: { color: WHITE, alpha: 0.08 },
} satisfies Record<string, ColorLayer>;

/** พื้นที่สว่างที่สุดที่เป็นไปได้ใต้ข้อความบนแผ่นกระจก: ภาพข้างหลังขาวล้วน และข้อความอยู่ตรงแสงสะท้อนพอดี */
const glassOverWhite = blend(glass.reflection, blend(glass.tint, WHITE));

/**
 * พื้นหลังของช่วงกลางหน้าแรก (ห้อง ขั้นตอน บรรยากาศ ที่ตั้ง): พื้นสีกรมท่าเข้มกับดวงแสงสามดวงที่เราวาดเอง
 *
 * ต่างจากภาพถ่ายตรงที่เรารู้ว่าพื้นหลังนี้สว่างได้มากที่สุดแค่ไหน: ทุกชั้นซ้อนกันที่จุดสว่างสุดของแต่ละชั้นพอดี (auroraPeak)
 * แผ่นกระจกบนพื้นหลังนี้ (frost) จึงโปร่งกว่าแผ่นกระจกบนภาพถ่ายได้ โดยข้อความยังอ่านได้ในกรณีแย่ที่สุดนั้น
 * ค่า alpha ของดวงแสงคือความทึบที่ใจกลางดวง (ขอบดวงจางจนโปร่งใส)
 */
export const aurora = {
  base: colors.slate[950],
  sky: { color: colors.sky[400], alpha: 0.46 },
  emerald: { color: colors.emerald[400], alpha: 0.4 },
  violet: { color: colors.violet[400], alpha: 0.42 },
  /** จุดของลายตาราง */
  dot: { color: WHITE, alpha: 0.07 },
  /** เม็ดเกรนละเอียด ช่วยไม่ให้การไล่สีเข้มเห็นเป็นแถบ */
  grain: { color: WHITE, alpha: 0.04 },
  /** เงาเข้มใต้หัวข้อของแต่ละส่วน ซึ่งวางบนพื้นหลังโดยตรง ไม่ได้อยู่บนแผ่นกระจก */
  scrim: { color: colors.slate[950], alpha: 0.6 },
} as const;

/** สีที่สว่างที่สุดที่พื้นหลังแสงสีแสดงได้ (ชุดทดสอบหน้าจอใช้สีนี้แทนพื้นหลังตอนวัดกรณีแย่ที่สุด) */
export const auroraPeak = [aurora.sky, aurora.emerald, aurora.violet, aurora.dot, aurora.grain].reduce(
  (under, layer) => blend(layer, under),
  aurora.base as string,
);

/** ความสดของสีที่แผ่นกระจกเร่งให้พื้นหลัง (backdrop-filter: saturate) ต้องตรงกับค่าใน landing.css */
export const FROST_SATURATION = 1.5;

/** แผ่นกระจกฝ้าบนพื้นหลังแสงสี: การ์ดห้อง ขั้นตอน จุดเด่น กรอบภาพ และการ์ดที่ตั้ง */
export const frost = {
  /** ชั้นสีเข้มของแผ่น โปร่งกว่า glass.tint เพราะพื้นหลังสว่างได้จำกัด */
  tint: { color: colors.slate[950], alpha: 0.52 },
  /** แสงสะท้อนที่มุมบนซ้ายของแผ่น (ค่าสูงสุดของการไล่สี) */
  sheen: { color: WHITE, alpha: 0.07 },
  /** พื้นของป้าย ปุ่มรอง และวงไอคอนที่วางซ้อนบนแผ่นอีกชั้น */
  fill: { color: WHITE, alpha: 0.09 },
  fillHover: { color: WHITE, alpha: 0.14 },
  /** เส้นขอบของแผ่น (ของตกแต่ง) */
  line: { color: WHITE, alpha: 0.16 },
  /** แสงที่ตามตัวชี้บนการ์ดห้อง (ค่าสูงสุดที่ใจกลางแสง) */
  spotlight: { color: colors.sky[400], alpha: 0.05 },
} satisfies Record<string, ColorLayer>;

/** พื้นที่สว่างที่สุดใต้หัวข้อของส่วน: พื้นหลังสว่างสุดใต้เงาเข้ม */
const headOverPeak = blend(aurora.scrim, auroraPeak);
/** พื้นที่สว่างที่สุดใต้ข้อความบนแผ่นกระจกฝ้า: พื้นหลังสว่างสุดที่ถูกเร่งความสด ใต้ชั้นสีเข้มและแสงสะท้อน */
const frostOverPeak = blend(frost.sheen, blend(frost.tint, saturate(auroraPeak, FROST_SATURATION)));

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
  { name: 'หัวข้อบนแผ่นกระจก (ภาพข้างหลังขาวล้วน)', foreground: WHITE, background: glassOverWhite },
  { name: 'ข้อความรองบนแผ่นกระจก', foreground: palette.neutral[200], background: glassOverWhite },
  { name: 'คำเน้นไล่สีบนแผ่นกระจก ช่วงสีฟ้า', foreground: palette.primary[200], background: glassOverWhite },
  { name: 'คำเน้นไล่สีบนแผ่นกระจก ช่วงสีเขียว', foreground: palette.cta[200], background: glassOverWhite },
  { name: 'ป้ายและปุ่มรองบนแผ่นกระจก', foreground: WHITE, background: blend(glass.fill, glassOverWhite) },
  { name: 'ปุ่มรองตอนชี้และเมนูที่เลือกอยู่บนแผ่นกระจก', foreground: WHITE, background: blend(glass.fillHover, glassOverWhite) },
  { name: 'ปุ่มจองขณะแสงกวาดผ่าน', foreground: WHITE, background: blend(glass.sheen, palette.cta[700]) },
  { name: 'หัวข้อของส่วนบนพื้นหลังแสงสี (พื้นหลังสว่างสุด)', foreground: WHITE, background: headOverPeak },
  { name: 'คำอธิบายของส่วนบนพื้นหลังแสงสี', foreground: palette.neutral[200], background: headOverPeak },
  { name: 'คำกำกับของส่วนบนพื้นหลังแสงสี', foreground: palette.primary[300], background: headOverPeak },
  { name: 'หัวข้อบนแผ่นกระจกฝ้า (พื้นหลังสว่างสุด)', foreground: WHITE, background: frostOverPeak },
  { name: 'ข้อความรองบนแผ่นกระจกฝ้า', foreground: palette.neutral[200], background: frostOverPeak },
  { name: 'ลิงก์และตัวเลขเน้นบนแผ่นกระจกฝ้า', foreground: palette.primary[200], background: frostOverPeak },
  { name: 'ป้ายอุปกรณ์บนแผ่นกระจกฝ้า', foreground: palette.neutral[100], background: blend(frost.fill, frostOverPeak) },
  { name: 'ปุ่มรองบนแผ่นกระจกฝ้า', foreground: WHITE, background: blend(frost.fill, frostOverPeak) },
  { name: 'ปุ่มรองตอนชี้และปุ่มห้อง (keycap) บนแผ่นกระจกฝ้า', foreground: WHITE, background: blend(frost.fillHover, frostOverPeak) },
  { name: 'ข้อความรองบนการ์ดห้องขณะแสงตามตัวชี้', foreground: palette.neutral[200], background: blend(frost.spotlight, frostOverPeak) },
];

/** คู่สีของขอบและกรอบโฟกัส ต้องได้อย่างน้อย 3:1 (WCAG 1.4.11) */
export const nonTextPairs: ColorPair[] = [
  { name: 'ขอบช่องกรอกบนการ์ด', foreground: line.strong, background: surface.card },
  { name: 'ขอบช่องกรอกบนพื้นหน้า', foreground: line.strong, background: surface.canvas },
  { name: 'กรอบโฟกัสบนการ์ด', foreground: palette.primary[600], background: surface.card },
  { name: 'กรอบโฟกัสบนพื้นหน้า', foreground: palette.primary[600], background: surface.canvas },
  { name: 'กรอบโฟกัสสีขาวบนแผ่นกระจก', foreground: WHITE, background: glassOverWhite },
  { name: 'ไอคอนสีเขียวบนป้ายของแผ่นกระจก', foreground: palette.cta[300], background: blend(glass.fill, glassOverWhite) },
  { name: 'กรอบโฟกัสสีขาวบนพื้นหลังแสงสี', foreground: WHITE, background: auroraPeak },
  { name: 'กรอบโฟกัสสีขาวบนแผ่นกระจกฝ้า', foreground: WHITE, background: frostOverPeak },
  { name: 'ไอคอนสีฟ้าในวงไอคอนของแผ่นกระจกฝ้า', foreground: palette.primary[300], background: blend(frost.fill, frostOverPeak) },
  { name: 'ไอคอนสีเขียวในวงไอคอนของแผ่นกระจกฝ้า', foreground: palette.cta[300], background: blend(frost.fill, frostOverPeak) },
  { name: 'แถบเลื่อนของหน้าแรก', foreground: palette.neutral[400], background: aurora.base },
];
