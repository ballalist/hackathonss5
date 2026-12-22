/**
 * อ่านไฟล์ PNG ของภาพหน้าจอเป็นค่าสีรายจุด
 *
 * รองรับเฉพาะรูปแบบที่ Chrome ใช้กับภาพหน้าจอ: สี 8 บิตต่อช่อง แบบ RGB หรือ RGBA ไม่ interlace
 * รูปแบบอื่นแจ้งข้อผิดพลาดแทนการเดา ผู้เรียก (contrast.mjs) ยังตรวจผลซ้ำด้วยจุดสีอ้างอิงที่รู้ค่าแน่นอน
 */
import { inflateSync } from 'node:zlib';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** จำนวนช่องสีต่อจุดของแต่ละชนิดสี: 2 = RGB, 6 = RGBA */
const CHANNELS_BY_COLOR_TYPE = { 2: 3, 6: 4 };

/** ตัวทำนายแบบ Paeth ของ PNG: เลือกจุดข้างเคียง (ซ้าย บน หรือบนซ้าย) ที่ใกล้ค่าประมาณที่สุด */
function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const fromLeft = Math.abs(estimate - left);
  const fromUp = Math.abs(estimate - up);
  const fromUpLeft = Math.abs(estimate - upLeft);
  if (fromLeft <= fromUp && fromLeft <= fromUpLeft) return left;
  return fromUp <= fromUpLeft ? up : upLeft;
}

/** @returns {{ width: number, height: number, channels: number, pixels: Uint8Array }} ค่าสีเรียงทีละแถวจากบนลงล่าง */
export function decodePng(bytes) {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!SIGNATURE.every((byte, index) => file[index] === byte)) throw new Error('ไม่ใช่ไฟล์ PNG');

  let header = null;
  const compressed = [];
  for (let offset = SIGNATURE.length; offset < file.length; ) {
    const length = file.readUInt32BE(offset);
    const type = file.toString('latin1', offset + 4, offset + 8);
    const data = file.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        interlace: data[12],
      };
    } else if (type === 'IDAT') {
      compressed.push(data);
    } else if (type === 'IEND') {
      break;
    }
    // แต่ละ chunk: ความยาว 4 ไบต์ ชนิด 4 ไบต์ ข้อมูล และ CRC 4 ไบต์
    offset += 12 + length;
  }

  const channels = CHANNELS_BY_COLOR_TYPE[header?.colorType];
  if (!header || header.bitDepth !== 8 || !channels || header.interlace !== 0) {
    throw new Error(`รูปแบบ PNG ที่ไม่รองรับ: ${JSON.stringify(header)}`);
  }

  const { width, height } = header;
  const stride = width * channels;
  // ข้อมูลที่คลายแล้ว: แต่ละแถวขึ้นต้นด้วยชนิดของตัวกรอง 1 ไบต์
  const filtered = inflateSync(Buffer.concat(compressed));
  if (filtered.length !== (stride + 1) * height) throw new Error('ข้อมูลภาพใน PNG ยาวไม่ตรงกับขนาดภาพ');

  const pixels = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filterType = filtered[y * (stride + 1)];
    const source = y * (stride + 1) + 1;
    const target = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? pixels[target + x - channels] : 0;
      const up = y > 0 ? pixels[target + x - stride] : 0;
      const upLeft = x >= channels && y > 0 ? pixels[target + x - stride - channels] : 0;
      let predicted;
      if (filterType === 0) predicted = 0;
      else if (filterType === 1) predicted = left;
      else if (filterType === 2) predicted = up;
      else if (filterType === 3) predicted = (left + up) >> 1;
      else if (filterType === 4) predicted = paeth(left, up, upLeft);
      else throw new Error(`ตัวกรองของ PNG ที่ไม่รู้จัก: ${filterType}`);
      pixels[target + x] = (filtered[source + x] + predicted) & 0xff;
    }
  }
  return { width, height, channels, pixels };
}
