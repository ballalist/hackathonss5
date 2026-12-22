import { describe, expect, it } from 'vitest';
import { PHOTOS, PHOTO_FILE_COUNT, PHOTO_NAMES, PHOTO_WIDTHS } from './photos';

describe('ภาพประกอบของหน้าแรก', () => {
  it('ทุกภาพมีไฟล์ครบทุกขนาด และไม่มีไฟล์ที่ไม่ได้ใช้ค้างใน src/assets/landing', () => {
    for (const name of PHOTO_NAMES) {
      for (const width of PHOTO_WIDTHS) {
        expect(PHOTOS[name].sources[width], `${name}-${width}.webp`).toMatch(new RegExp(`${name}-${width}.*\\.webp$`));
      }
    }
    expect(PHOTO_FILE_COUNT).toBe(PHOTO_NAMES.length * PHOTO_WIDTHS.length);
  });

  it('ทุกภาพมีคำอธิบายภาษาไทยสำหรับ alt ที่ไม่ซ้ำกัน', () => {
    const descriptions = PHOTO_NAMES.map((name) => PHOTOS[name].description);
    for (const description of descriptions) {
      expect(description).toMatch(/[\u0E00-\u0E7F]/);
      expect(description.length).toBeGreaterThanOrEqual(20);
    }
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it('ทุกภาพระบุผู้เผยแพร่และหน้าของภาพบน Pixabay ที่ไม่ซ้ำกัน', () => {
    const sourceUrls = PHOTO_NAMES.map((name) => PHOTOS[name].sourceUrl);
    for (const name of PHOTO_NAMES) {
      expect(PHOTOS[name].author.trim()).not.toBe('');
      expect(PHOTOS[name].sourceUrl).toMatch(/^https:\/\/pixabay\.com\/photos\/[a-z0-9-]+-\d+\/$/);
    }
    expect(new Set(sourceUrls).size).toBe(sourceUrls.length);
  });
});
