import { describe, expect, it } from 'vitest';
import { FROST_SATURATION, aurora, auroraPeak, blend, frost, glass, layerCss, nonTextPairs, saturate, textPairs } from './tokens';

/** ความสว่างสัมพัทธ์ของสี sRGB ตามสูตรของ WCAG 2.x */
function relativeLuminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const srgb = ((value >> shift) & 255) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

function contrastRatio(first: string, second: string): number {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('ชั้นสีโปร่งแสงของแผ่นกระจก', () => {
  it('ผสมชั้นสีกับพื้นทึบเป็นสีที่เห็นจริง', () => {
    expect(blend({ color: '#000000', alpha: 0.5 }, '#FFFFFF')).toBe('#808080');
    expect(blend({ color: '#FFFFFF', alpha: 0 }, '#123456')).toBe('#123456');
    expect(blend({ color: '#FFFFFF', alpha: 1 }, '#123456')).toBe('#FFFFFF');
  });

  it('แผ่นกระจกบนภาพขาวล้วนได้สีเทาเข้มที่ใช้คำนวณคู่สี', () => {
    expect(blend(glass.tint, '#FFFFFF')).toBe('#494C58');
  });

  it('เขียนชั้นสีเป็นค่าที่ CSS ใช้ได้', () => {
    expect(layerCss({ color: '#020617', alpha: 0.72 })).toBe('rgb(2 6 23 / 0.72)');
  });
});

describe('การเร่งสีของแผ่นกระจกฝ้า (backdrop-filter: saturate)', () => {
  it('ค่า 1 ไม่เปลี่ยนสี และสีเทาไม่เปลี่ยนไม่ว่าเร่งเท่าไร', () => {
    expect(saturate('#648FB4', 1)).toBe('#648FB4');
    expect(saturate('#808080', FROST_SATURATION)).toBe('#808080');
  });

  it('ค่า 0 ได้สีเทาที่สว่างเท่าเดิมตามน้ำหนักของแต่ละช่องสี', () => {
    // 0.213 × 100 + 0.715 × 200 + 0.072 × 50 = 167.9
    expect(saturate('#64C832', 0)).toBe('#A8A8A8');
  });

  it('เร่งสีแล้วช่องสีที่เด่นสว่างขึ้น ช่องที่ด้อยมืดลง และไม่มีช่องไหนเกินขอบเขตของสี', () => {
    const [red, green, blue] = [1, 3, 5].map((at) => Number.parseInt(saturate('#648FB4', FROST_SATURATION).slice(at, at + 2), 16));
    expect(red).toBeLessThan(0x64);
    expect(blue).toBeGreaterThan(0xb4);
    expect(green).toBeGreaterThan(red);
    expect(saturate('#0000FF', 3)).toBe('#0000FF');
  });
});

describe('พื้นหลังแสงสีของหน้าแรก', () => {
  it('สีที่สว่างที่สุดสว่างกว่าดวงแสงดวงใดดวงหนึ่งบนพื้นเข้ม เพราะนับทุกดวงซ้อนกัน', () => {
    for (const glow of [aurora.sky, aurora.emerald, aurora.violet]) {
      expect(relativeLuminance(auroraPeak)).toBeGreaterThan(relativeLuminance(blend(glow, aurora.base)));
    }
  });

  it('ข้อความสีขาวอ่านไม่ได้เมื่อวางบนพื้นหลังที่สว่างที่สุดโดยตรง จึงต้องมีเงาเข้มหรือแผ่นกระจกรองเสมอ', () => {
    expect(contrastRatio('#FFFFFF', auroraPeak)).toBeLessThan(4.5);
    expect(contrastRatio('#FFFFFF', blend(aurora.scrim, auroraPeak))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFFFFF', blend(frost.tint, saturate(auroraPeak, FROST_SATURATION)))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('อัตราส่วนความต่างสีของ design token', () => {
  it('คำนวณตามสูตรของ WCAG: ดำบนขาวได้ 21:1 และสีเดียวกันได้ 1:1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#0369A1', '#0369a1')).toBeCloseTo(1, 5);
  });

  it.each(textPairs)('ข้อความ: $name ได้อย่างน้อย 4.5:1', ({ foreground, background }) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(nonTextPairs)('ขอบและกรอบโฟกัส: $name ได้อย่างน้อย 3:1', ({ foreground, background }) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(3);
  });
});
