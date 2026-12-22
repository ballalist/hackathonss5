import { describe, expect, it } from 'vitest';
import { blend, glass, layerCss, nonTextPairs, textPairs } from './tokens';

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
