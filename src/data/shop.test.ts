import { describe, expect, it } from 'vitest';
import firebaseConfigText from '../../firebase.json?raw';
import { mapDirectionsUrl, mapEmbedUrl, mapPlaceUrl, shop } from './shop';

/** ค่าของ directive หนึ่งใน Content-Security-Policy ที่ firebase.json ส่งให้ทุกหน้า */
function cspSources(directive: string): string[] {
  const config = JSON.parse(firebaseConfigText) as {
    hosting: { headers: Array<{ headers: Array<{ key: string; value: string }> }> };
  };
  const policy = config.hosting.headers
    .flatMap((rule) => rule.headers)
    .find((header) => header.key === 'Content-Security-Policy');
  const parts = (policy?.value ?? '').split(';').map((part) => part.trim().split(/\s+/));
  return parts.find(([name]) => name === directive)?.slice(1) ?? [];
}

describe('ที่ตั้งร้านและลิงก์แผนที่', () => {
  const coordinates = `${shop.latitude},${shop.longitude}`;

  it('ที่ตั้งตัวอย่างมีข้อมูลครบ และพิกัดอยู่ในประเทศไทย', () => {
    expect(shop.addressLines.length).toBeGreaterThan(0);
    expect(shop.addressLines.every((line) => line.trim().length > 0)).toBe(true);
    expect(shop.latitude).toBeGreaterThan(5);
    expect(shop.latitude).toBeLessThan(21);
    expect(shop.longitude).toBeGreaterThan(97);
    expect(shop.longitude).toBeLessThan(106);
  });

  it('แผนที่แบบฝังชี้พิกัดของร้าน เป็นภาษาไทย และไม่ใช้ API key', () => {
    const url = new URL(mapEmbedUrl(shop));
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps');
    expect(url.searchParams.get('q')).toBe(coordinates);
    expect(url.searchParams.get('z')).toBe(String(shop.mapZoom));
    expect(url.searchParams.get('hl')).toBe('th');
    expect(url.searchParams.get('output')).toBe('embed');
    expect(url.searchParams.has('key')).toBe(false);
  });

  it('CSP ของเว็บอนุญาตให้ฝังหน้าจากโดเมนของแผนที่ และไม่อนุญาตโดเมนอื่น', () => {
    expect(cspSources('frame-src')).toEqual([new URL(mapEmbedUrl(shop)).origin]);
  });

  it('ลิงก์เปิดตำแหน่งและลิงก์ขอเส้นทางใช้รูปแบบ Maps URLs ของ Google', () => {
    const place = new URL(mapPlaceUrl(shop));
    expect(place.origin + place.pathname).toBe('https://www.google.com/maps/search/');
    expect(place.searchParams.get('api')).toBe('1');
    expect(place.searchParams.get('query')).toBe(coordinates);

    const directions = new URL(mapDirectionsUrl(shop));
    expect(directions.origin + directions.pathname).toBe('https://www.google.com/maps/dir/');
    expect(directions.searchParams.get('api')).toBe('1');
    expect(directions.searchParams.get('destination')).toBe(coordinates);
  });
});
