/**
 * ที่ตั้งและช่องทางติดต่อของร้านที่หน้าแรกแสดง
 *
 * สถานะของค่า: ที่ตั้งเป็นข้อมูลตัวอย่างที่ผู้พัฒนากำหนดขึ้นสำหรับต้นแบบ ไม่ใช่ที่อยู่จริงของร้าน
 * และไม่ใช่สิ่งที่พี่แนนยืนยัน เมื่อได้ที่อยู่จริง ให้แก้ไฟล์นี้ไฟล์เดียว
 * ข้อความที่อยู่ แผนที่ และลิงก์นำทางของหน้าแรกจะเปลี่ยนตาม แล้วเปลี่ยน isSample เป็น false เพื่อเอาป้าย "ข้อมูลตัวอย่าง" ออก
 */
export interface ShopLocation {
  name: string;
  /** true = ที่ตั้งด้านล่างเป็นข้อมูลตัวอย่าง หน้าแรกจะกำกับไว้ให้ผู้ใช้เห็น */
  isSample: boolean;
  addressLines: string[];
  /** จุดสังเกตสำหรับคนเดินทางมา */
  landmark: string;
  latitude: number;
  longitude: number;
  /** ระดับซูมของแผนที่ (15 = ระดับย่าน 17 = ระดับอาคาร) */
  mapZoom: number;
  /** ช่องทางติดต่อ: พี่แนนยืนยันว่าลูกค้าติดต่อผ่าน LINE OA ของร้าน (R01) ส่วนชื่อบัญชียังไม่มีข้อมูล จึงไม่ระบุ */
  contact: string;
}

export const shop: ShopLocation = {
  name: 'SPACEBAR',
  isSample: true,
  addressLines: ['ชั้น 2 อาคารตัวอย่าง ถนนพระรามที่ 1', 'แขวงปทุมวัน เขตปทุมวัน กรุงเทพมหานคร 10330'],
  landmark: 'ใกล้สถานีรถไฟฟ้า BTS สยาม',
  latitude: 13.7456,
  longitude: 100.5341,
  mapZoom: 16,
  contact: 'LINE Official Account ของร้าน',
};

const GOOGLE_MAPS = 'https://www.google.com/maps';

const coordinates = (place: ShopLocation) => `${place.latitude},${place.longitude}`;

/**
 * ที่อยู่ของแผนที่ Google แบบฝังในหน้า (ไม่ใช้ API key)
 * ต้องขึ้นต้นด้วย https://www.google.com เพราะ CSP ของเว็บ (firebase.json) อนุญาตให้ฝังหน้าจากโดเมนนี้เท่านั้น
 */
export function mapEmbedUrl(place: ShopLocation): string {
  const query = new URLSearchParams({
    q: coordinates(place),
    z: String(place.mapZoom),
    hl: 'th',
    output: 'embed',
  });
  return `${GOOGLE_MAPS}?${query}`;
}

/** ลิงก์เปิดตำแหน่งร้านใน Google Maps (รูปแบบ Maps URLs ที่ใช้ได้ทั้งเว็บและแอป) */
export function mapPlaceUrl(place: ShopLocation): string {
  return `${GOOGLE_MAPS}/search/?${new URLSearchParams({ api: '1', query: coordinates(place) })}`;
}

/** ลิงก์ขอเส้นทางมาที่ร้าน จุดเริ่มต้นให้ Google Maps ถามผู้ใช้เอง */
export function mapDirectionsUrl(place: ShopLocation): string {
  return `${GOOGLE_MAPS}/dir/?${new URLSearchParams({ api: '1', destination: coordinates(place) })}`;
}
