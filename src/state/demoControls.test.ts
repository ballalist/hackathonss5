import { describe, expect, it } from 'vitest';
import { DemoControls, parseDemoNow } from './demoControls';

describe('parseDemoNow: เวลาจำลองจากที่อยู่หน้าเว็บ', () => {
  it('อ่านวันและเวลาในรูปแบบ YYYY-MM-DDTHH:mm', () => {
    expect(parseDemoNow('?demoNow=2026-12-19T14:50')).toEqual({ date: '2026-12-19', minute: 14 * 60 + 50 });
  });

  it('ไม่มีค่าหรือรูปแบบผิดให้ใช้เวลาจริง (null)', () => {
    expect(parseDemoNow('')).toBeNull();
    expect(parseDemoNow('?other=1')).toBeNull();
    expect(parseDemoNow('?demoNow=2026-12-19')).toBeNull();
    expect(parseDemoNow('?demoNow=19/12/2026T14:50')).toBeNull();
  });

  it('วันที่หรือเวลาที่ไม่มีจริงให้ใช้เวลาจริง (null)', () => {
    expect(parseDemoNow('?demoNow=2026-02-30T10:00')).toBeNull();
    expect(parseDemoNow('?demoNow=2026-12-19T25:00')).toBeNull();
  });
});

describe('DemoControls', () => {
  it('เหตุการณ์จำลองใช้ได้หนึ่งครั้งแล้วปิดเอง', () => {
    const controls = new DemoControls();
    controls.update({ failNextRequest: true });

    expect(controls.consume('failNextRequest')).toBe(true);
    expect(controls.consume('failNextRequest')).toBe(false);
    expect(controls.getState().failNextRequest).toBe(false);
  });

  it('เมื่อตั้งเวลาจำลอง นาฬิกาของระบบคืนเวลานั้น และแจ้งผู้ที่ติดตามอยู่', () => {
    const controls = new DemoControls();
    let notified = 0;
    controls.subscribe(() => {
      notified += 1;
    });

    controls.update({ simulatedNow: { date: '2026-12-19', minute: 13 * 60 } });

    // 13:00 เวลาร้าน (UTC+7) คือ 06:00 UTC
    expect(controls.nowMs()).toBe(Date.UTC(2026, 11, 19, 6, 0));
    expect(notified).toBe(1);
  });
});
