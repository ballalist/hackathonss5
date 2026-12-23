import { describe, expect, it } from 'vitest';
import {
  type WheelGate,
  buildStops,
  createWheelGate,
  easeInOutCubic,
  findActivePanel,
  findStop,
  glideDuration,
  judgeWheel,
} from './landingScroll';

/** ส่งเหตุการณ์ของล้อเข้าไปตามลำดับ คืนผลของแต่ละเหตุการณ์ */
function feed(gate: WheelGate, events: Array<[at: number, delta: number]>): number[] {
  return events.map(([at, delta]) => judgeWheel(gate, at, delta));
}

describe('จุดหยุดของการสแนปทีละส่วน', () => {
  it('ทุกส่วนพอดีจอ: หยุดที่ขอบบนของแต่ละส่วน และท้ายหน้าเป็นจุดหยุดสุดท้าย', () => {
    const panels = [
      { top: 0, height: 700 },
      { top: 700, height: 736 },
      { top: 1436, height: 736 },
    ];
    expect(buildStops(panels, 736, 2500)).toEqual([0, 700, 1436, 2500]);
  });

  it('ส่วนที่สูงกว่าจอมีจุดหยุดเพิ่มข้างใน จุดสุดท้ายคือขอบล่างของส่วนชิดขอบล่างของจอ', () => {
    // ส่วนสูง 2000 บนจอ 700: ที่ซ่อนอยู่ 1300 แบ่งเป็น 3 ช่วง (ช่วงละไม่เกิน 85% ของจอ)
    const stops = buildStops([{ top: 1000, height: 2000 }], 700, 5000);
    expect(stops).toEqual([1000, 1433, 1867, 2300, 5000]);
    const steps = stops.slice(1, 4).map((stop, index) => stop - stops[index]);
    expect(Math.max(...steps)).toBeLessThanOrEqual(700 * 0.85);
  });

  it('ส่วนที่สูงเกินจอเพียงเล็กน้อย (ระยะเว้นท้ายส่วน) ไม่มีจุดหยุดเพิ่ม', () => {
    expect(buildStops([{ top: 0, height: 740 }], 700, 2000)).toEqual([0, 2000]);
    expect(buildStops([{ top: 0, height: 760 }], 700, 2000)).toEqual([0, 60, 2000]);
  });

  it('จุดหยุดที่เกือบซ้อนกันรวมเป็นจุดเดียว และไม่มีจุดไหนเลยท้ายหน้า', () => {
    // ส่วนสุดท้ายเริ่มใกล้ท้ายหน้ามาก จุดหยุดของส่วนนั้นจึงรวมกับท้ายหน้า
    expect(buildStops([{ top: 0, height: 500 }, { top: 990, height: 500 }], 700, 1000)).toEqual([0, 1000]);
    // ส่วนที่อยู่เลยท้ายหน้า (เนื้อหาสั้นกว่าจอ) ถูกดึงกลับมาที่ท้ายหน้า
    expect(buildStops([{ top: 0, height: 500 }, { top: 3000, height: 500 }], 700, 1200)).toEqual([0, 1200]);
  });

  it('ท้ายหน้าที่ยาวกว่าจอ (ผู้ใช้กางรายการท้ายหน้า) นับเป็นอีกส่วนหนึ่ง จึงมีจุดหยุดข้างในเหมือนส่วนอื่น', () => {
    // ส่วนสุดท้ายจบที่ 1400 ตามด้วยท้ายหน้าสูง 1500 บนจอ 700: หน้าเลื่อนได้ถึง 2200
    const panels = [
      { top: 0, height: 700 },
      { top: 700, height: 700 },
    ];
    const tail = { top: 1400, height: 1500 };
    expect(buildStops([...panels, tail], 700, 2200)).toEqual([0, 700, 1400, 1800, 2200]);
  });

  it('ท้ายหน้าที่สั้นกว่าจอรวมกับจุดหยุดท้ายหน้า', () => {
    const tail = { top: 1400, height: 320 };
    expect(buildStops([{ top: 0, height: 700 }, { top: 700, height: 700 }, tail], 700, 1020)).toEqual([0, 700, 1020]);
  });

  it('หน้าที่ไม่มีส่วนให้สแนป ยังมีท้ายหน้าเป็นจุดหยุด', () => {
    expect(buildStops([], 700, 900)).toEqual([900]);
    expect(buildStops([], 700, 0)).toEqual([0]);
  });
});

describe('การหาจุดหยุดถัดไป', () => {
  const stops = [0, 700, 1436, 2500];

  it('เลื่อนลงไปจุดถัดไป และเลื่อนขึ้นกลับจุดก่อนหน้า', () => {
    expect(findStop(stops, 0, 1)).toBe(700);
    expect(findStop(stops, 700, 1)).toBe(1436);
    expect(findStop(stops, 1436, -1)).toBe(700);
  });

  it('อยู่ระหว่างจุดหยุด (ผู้ใช้ลากแถบเลื่อนไปเอง): ไปจุดที่ใกล้ที่สุดในทิศนั้น', () => {
    expect(findStop(stops, 900, 1)).toBe(1436);
    expect(findStop(stops, 900, -1)).toBe(700);
  });

  it('ตำแหน่งที่คลาดจากจุดหยุดไม่ถึงสองจุดภาพ ถือว่าอยู่ที่จุดนั้นแล้ว', () => {
    expect(findStop(stops, 698.5, 1)).toBe(1436);
    expect(findStop(stops, 701.5, -1)).toBe(0);
  });

  it('สุดหน้าแล้วไม่มีจุดหยุดให้ไป', () => {
    expect(findStop(stops, 2500, 1)).toBeNull();
    expect(findStop(stops, 0, -1)).toBeNull();
  });
});

describe('ส่วนที่ผู้ใช้อยู่ตอนนี้', () => {
  const tops = [0, 700, 1436];

  it('คือส่วนสุดท้ายที่ขอบบนอยู่เหนือจุดสังเกต', () => {
    expect(findActivePanel(tops, 0)).toBe(0);
    expect(findActivePanel(tops, 699)).toBe(0);
    expect(findActivePanel(tops, 700)).toBe(1);
    expect(findActivePanel(tops, 5000)).toBe(2);
  });

  it('จุดสังเกตอยู่เหนือทุกส่วน: ถือว่าอยู่ส่วนแรก', () => {
    expect(findActivePanel(tops, -50)).toBe(0);
  });
});

describe('จังหวะของการเลื่อนแบบนุ่มนวล', () => {
  it('ระยะไกลใช้เวลานานกว่าระยะสั้น แต่ไม่เกินหนึ่งวินาที และไม่สั้นจนเหมือนกระโดด', () => {
    expect(glideDuration(10)).toBe(380);
    expect(glideDuration(-700)).toBe(710);
    expect(glideDuration(700)).toBe(710);
    expect(glideDuration(4000)).toBe(1000);
    expect(glideDuration(700)).toBeGreaterThan(glideDuration(100));
  });

  it('เริ่มที่ 0 จบที่ 1 ครึ่งทางอยู่ตรงกลาง และไม่ถอยหลังระหว่างทาง', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    const samples = Array.from({ length: 101 }, (_, index) => easeInOutCubic(index / 100));
    samples.slice(1).forEach((value, index) => expect(value).toBeGreaterThanOrEqual(samples[index]));
  });

  it('ออกตัวและผ่อนลงช้ากว่าช่วงกลางทาง', () => {
    const start = easeInOutCubic(0.1) - easeInOutCubic(0);
    const middle = easeInOutCubic(0.55) - easeInOutCubic(0.45);
    const end = easeInOutCubic(1) - easeInOutCubic(0.9);
    expect(start).toBeLessThan(middle);
    expect(end).toBeLessThan(middle);
  });
});

describe('ตัวกรองเหตุการณ์ของล้อเมาส์และทัชแพด', () => {
  it('ล้อเมาส์หนึ่งร่องเท่ากับเลื่อนหนึ่งครั้ง ทั้งลงและขึ้น', () => {
    expect(judgeWheel(createWheelGate(), 1000, 100)).toBe(1);
    expect(judgeWheel(createWheelGate(), 1000, -100)).toBe(-1);
  });

  it('ระหว่างที่หน้ากำลังเลื่อนไปจุดหยุด เหตุการณ์ที่ตามมาถูกกลืนทั้งหมด', () => {
    const gate = createWheelGate();
    expect(judgeWheel(gate, 1000, 100)).toBe(1);
    gate.lockedUntil = 1800;
    expect(feed(gate, [[1100, 100], [1400, 100], [1799, 100]])).toEqual([0, 0, 0]);
  });

  it('หมุนล้อต่อเนื่อง: พอหน้าเลื่อนถึงจุดหยุด ร่องถัดไปพาไปส่วนถัดไปทันที', () => {
    const gate = createWheelGate();
    judgeWheel(gate, 1000, 100);
    gate.lockedUntil = 1800;
    judgeWheel(gate, 1750, 100);
    expect(judgeWheel(gate, 1830, 100)).toBe(1);
  });

  it('ทัชแพด: ค่าเล็ก ๆ สะสมจนถึงระยะที่กำหนดจึงนับเป็นการเลื่อนหนึ่งครั้ง', () => {
    const gate = createWheelGate();
    expect(feed(gate, [[1000, 4], [1016, 8], [1032, 10], [1048, 12]])).toEqual([0, 0, 0, 1]);
  });

  it('ทัชแพด: แรงเฉื่อยหลังยกนิ้วไม่พาข้ามไปอีกส่วน แม้การเลื่อนไปจุดหยุดจะจบแล้ว', () => {
    const gate = createWheelGate();
    feed(gate, [[1000, 20], [1016, 30]]);
    gate.lockedUntil = 1700;
    // แรงเฉื่อยค่อย ๆ เบาลงและมาถี่ ทั้งช่วงที่ยังล็อกและช่วงหลังล็อก
    const tail: Array<[number, number]> = [];
    for (let at = 1032, delta = 40; at < 2100; at += 16, delta = Math.max(1, delta * 0.96)) tail.push([at, delta]);
    expect(feed(gate, tail).every((result) => result === 0)).toBe(true);
  });

  it('ทัชแพด: เว้นช่วงแล้วปัดใหม่ นับเป็นการเลื่อนครั้งใหม่', () => {
    const gate = createWheelGate();
    feed(gate, [[1000, 20], [1016, 30]]);
    gate.lockedUntil = 1700;
    feed(gate, [[1032, 30], [1700, 2], [1716, 1]]);
    expect(feed(gate, [[1900, 6], [1916, 10], [1932, 14]])).toEqual([0, 0, 1]);
  });

  it('ทัชแพด: ปัดซ้ำทั้งที่แรงเฉื่อยยังไม่หมด รู้ได้จากค่าที่กลับมาแรงขึ้น', () => {
    const gate = createWheelGate();
    feed(gate, [[1000, 20], [1016, 30]]);
    gate.lockedUntil = 1700;
    feed(gate, [[1032, 30], [1700, 3], [1716, 3]]);
    // 3 → 9 แรงขึ้นเกินเท่าครึ่ง: เริ่มนับการเลื่อนครั้งใหม่ แล้วสะสมจนถึงระยะ
    expect(feed(gate, [[1732, 9], [1748, 16]])).toEqual([0, 1]);
  });

  it('เปลี่ยนทิศกลางทาง: ระยะที่สะสมไว้ในทิศเดิมไม่ถูกนับ', () => {
    const gate = createWheelGate();
    expect(feed(gate, [[1000, 10], [1016, 10], [1032, -10], [1048, -10], [1064, -10]])).toEqual([0, 0, 0, 0, -1]);
  });

  it('ค่าที่แรงพอ (ล้อเมาส์) ผ่านได้แม้มาต่อจากแรงเฉื่อยโดยไม่เว้นช่วง', () => {
    const gate = createWheelGate();
    judgeWheel(gate, 1000, 100);
    gate.lockedUntil = 1500;
    feed(gate, [[1400, 5], [1490, 5]]);
    expect(judgeWheel(gate, 1560, -100)).toBe(-1);
  });
});
