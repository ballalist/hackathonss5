import { describe, expect, it } from 'vitest';
import { ROUTES, parseHash } from './useHashRoute';

describe('parseHash', () => {
  it('เปิดเว็บโดยไม่ระบุหน้าได้หน้าแรก', () => {
    expect(parseHash('')).toEqual({ route: 'home', section: '' });
    expect(parseHash('#')).toEqual({ route: 'home', section: '' });
  });

  it.each(ROUTES)('รู้จักหน้า #%s', (route) => {
    expect(parseHash(`#${route}`)).toEqual({ route, section: '' });
  });

  it('อ่านส่วนย่อยของหน้าที่ต่อท้ายด้วย /', () => {
    expect(parseHash('#home/location')).toEqual({ route: 'home', section: 'location' });
    expect(parseHash('#home/')).toEqual({ route: 'home', section: '' });
  });

  it('ชื่อหน้าที่ไม่รู้จักได้หน้าแรกและไม่มีส่วนย่อย', () => {
    expect(parseHash('#unknown')).toEqual({ route: 'home', section: '' });
    expect(parseHash('#unknown/location')).toEqual({ route: 'home', section: '' });
    // ชื่อหน้าต้องตรงตัวพิมพ์ ลิงก์ในแอปใช้ตัวพิมพ์เล็กทั้งหมด
    expect(parseHash('#Book')).toEqual({ route: 'home', section: '' });
  });
});
