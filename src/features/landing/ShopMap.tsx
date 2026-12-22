import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { type ShopLocation, mapEmbedUrl } from '../../data/shop';

/**
 * แผนที่ Google ของที่ตั้งร้าน แบบฝังในหน้า
 *
 * - โหลดเมื่อเลื่อนมาใกล้เท่านั้น (loading="lazy") คนที่ไม่ได้เลื่อนถึงส่วนนี้จึงไม่มีคำขอไปหา Google
 * - กรอบมีสัดส่วนตายตัว หน้าจึงไม่ขยับตอนแผนที่โหลดเสร็จ
 * - ข้อความในกรอบเห็นได้จนกว่ากรอบจะโหลดเสร็จ ถ้าเน็ตช้า ผู้ใช้ยังรู้ว่ากดปุ่มข้าง ๆ แทนได้
 *   หน้าของเรารู้ไม่ได้ว่าในกรอบโหลดสำเร็จหรือไม่ (เบราว์เซอร์แจ้งว่าโหลดเสร็จแม้กรอบถูกบล็อก)
 *   ที่อยู่กับปุ่ม "เปิดใน Google Maps" จึงอยู่นอกกรอบเสมอ ไม่พึ่งแผนที่
 * - sandbox จำกัดสิ่งที่หน้าของ Google ทำได้: รันสคริปต์และเปิดแท็บใหม่ได้ แต่พาหน้าของเราไปที่อื่นไม่ได้
 * - ไม่ส่งที่อยู่ของหน้านี้ให้ Google (referrerPolicy)
 */
export function ShopMap({ place }: { place: ShopLocation }) {
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <div className="landing-map landing-reveal">
      {!isLoaded && (
        <div className="landing-map__placeholder">
          <Icon name="mapPin" size={28} />
          <p>กำลังโหลดแผนที่ ถ้าแผนที่ไม่ขึ้น ให้กดปุ่ม “เปิดใน Google Maps”</p>
        </div>
      )}
      <iframe
        className="absolute inset-0 h-full w-full border-0"
        title={`แผนที่ Google แสดงที่ตั้งของ ${place.name}`}
        src={mapEmbedUrl(place)}
        loading="lazy"
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        onLoad={() => setIsLoaded(true)}
      />
    </div>
  );
}
