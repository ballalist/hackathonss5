import { useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { type ShopLocation, mapEmbedUrl } from '../../data/shop';

/**
 * แผนที่ Google ของที่ตั้งร้าน แบบฝังในหน้า
 *
 * - โหลดเมื่อเลื่อนมาใกล้เท่านั้น (loading="lazy") คนที่ไม่ได้เลื่อนถึงส่วนนี้จึงไม่มีคำขอไปหา Google
 * - กรอบมีสัดส่วนตายตัว หน้าจึงไม่ขยับตอนแผนที่โหลดเสร็จ กรอบนอกเป็นแผ่นกระจกแบบเดียวกับกรอบภาพ
 * - ข้อความในกรอบเห็นได้จนกว่ากรอบจะโหลดเสร็จ ถ้าเน็ตช้า ผู้ใช้ยังรู้ว่ากดปุ่มข้าง ๆ แทนได้
 *   หน้าของเรารู้ไม่ได้ว่าในกรอบโหลดสำเร็จหรือไม่ (เบราว์เซอร์แจ้งว่าโหลดเสร็จแม้กรอบถูกบล็อก)
 *   ที่อยู่กับปุ่ม "เปิดใน Google Maps" จึงอยู่นอกกรอบเสมอ ไม่พึ่งแผนที่
 * - sandbox จำกัดสิ่งที่หน้าของ Google ทำได้: รันสคริปต์และเปิดแท็บใหม่ได้ แต่พาหน้าของเราไปที่อื่นไม่ได้
 * - ไม่ส่งที่อยู่ของหน้านี้ให้ Google (referrerPolicy)
 *
 * แผ่นกันล้อเมาส์ (.landing-map__guard)
 * ล้อเมาส์ที่หมุนบนแผนที่เป็นเหตุการณ์ของหน้า Google ในกรอบ หน้าของเราไม่ได้รับ การสแนปทีละส่วนจึงสะดุดตรงแผนที่
 * (หน้าเลื่อนไปนิดเดียวและ Google ขึ้นข้อความให้กด Ctrl) จึงวางแผ่นใสทับแผนที่ไว้ก่อน ล้อเมาส์บนแผ่นนี้เป็นเหตุการณ์ของหน้าเรา
 * ผู้ใช้คลิกแผ่นหนึ่งครั้งเพื่อใช้แผนที่ และแผ่นกลับมาเมื่อเมาส์ออกจากแผนที่
 * CSS แสดงแผ่นนี้เฉพาะเมื่อหน้าแรกเปิดการสแนปอยู่และอุปกรณ์ใช้เมาส์ (landing.css) กรณีอื่นแผนที่ใช้ได้ทันทีเหมือนเดิม
 * ผู้ใช้คีย์บอร์ดกด Tab เข้าแผนที่ได้โดยตรงอยู่แล้ว แผ่นนี้จึงไม่อยู่ในลำดับของ Tab
 */
export function ShopMap({ place }: { place: ShopLocation }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isGuarded, setIsGuarded] = useState(true);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const activateMap = () => {
    setIsGuarded(false);
    // ปุ่มที่เพิ่งกดกำลังจะหายไป จึงย้ายโฟกัสเข้าแผนที่ ไม่ปล่อยให้โฟกัสหลุดไปต้นหน้า
    frameRef.current?.focus();
  };

  return (
    <div className="landing-frost landing-frame landing-reveal">
      <div
        className="landing-map"
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setIsGuarded(true);
        }}
      >
        {!isLoaded && (
          <div className="landing-map__placeholder">
            <Icon name="mapPin" size={28} />
            <p>กำลังโหลดแผนที่ ถ้าแผนที่ไม่ขึ้น ให้กดปุ่ม “เปิดใน Google Maps”</p>
          </div>
        )}
        <iframe
          ref={frameRef}
          className="absolute inset-0 h-full w-full border-0"
          title={`แผนที่ Google แสดงที่ตั้งของ ${place.name}`}
          src={mapEmbedUrl(place)}
          loading="lazy"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          onLoad={() => setIsLoaded(true)}
        />
        {isGuarded && (
          <button type="button" className="landing-map__guard" tabIndex={-1} onClick={activateMap}>
            <span className="landing-map__hint">
              <Icon name="mapPin" size={16} />
              คลิกเพื่อเลื่อนหรือซูมแผนที่
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
