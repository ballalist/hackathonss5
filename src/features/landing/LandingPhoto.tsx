import { cx } from '../../components/cx';
import { PHOTOS, PHOTO_SIZE, PHOTO_WIDTHS, type PhotoName } from './photos';

interface LandingPhotoProps {
  name: PhotoName;
  /** ความกว้างที่ภาพแสดงจริงในแต่ละช่วงจอ (ค่าของ attribute sizes) เบราว์เซอร์ใช้เลือกไฟล์จาก srcset */
  sizes: string;
  /** ภาพแรกของหน้า: โหลดทันทีและให้ความสำคัญสูง ภาพอื่นโหลดเมื่อเลื่อนมาใกล้ */
  priority?: boolean;
  className?: string;
}

/**
 * ภาพประกอบของหน้าแรก: มีสามขนาดให้เบราว์เซอร์เลือก และบอกสัดส่วนไว้ล่วงหน้า หน้าจึงไม่ขยับตอนภาพโหลดเสร็จ
 * ลำดับของ attribute มีผล: loading, sizes และ srcset ต้องมาก่อน src มิฉะนั้นบางเบราว์เซอร์เริ่มโหลดไฟล์จาก src ไปก่อน
 */
export function LandingPhoto({ name, sizes, priority = false, className }: LandingPhotoProps) {
  const photo = PHOTOS[name];
  // React 18 ยังไม่รู้จัก prop fetchPriority จึงส่งเป็นชื่อ attribute ตัวพิมพ์เล็กตรง ๆ
  const priorityHint = priority ? { fetchpriority: 'high' } : {};
  return (
    <img
      {...priorityHint}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      sizes={sizes}
      srcSet={PHOTO_WIDTHS.map((width) => `${photo.sources[width]} ${width}w`).join(', ')}
      src={photo.sources[900]}
      width={PHOTO_SIZE.width}
      height={PHOTO_SIZE.height}
      alt={photo.description}
      className={className}
    />
  );
}

/**
 * กรอบภาพที่ครอบภาพให้เต็มกรอบ (สัดส่วนของกรอบกำหนดจาก className) พร้อมป้าย "ภาพประกอบ"
 * ทุกภาพของหน้าแรกต้องมีป้ายนี้ เพราะเป็นภาพจากคลังภาพ ไม่ใช่ภาพสถานที่จริงของร้าน
 */
export function PhotoFrame({ className, ...photo }: LandingPhotoProps) {
  return (
    <figure className={cx('landing-photo', className)}>
      <LandingPhoto {...photo} className="h-full w-full object-cover" />
      <figcaption className="landing-photo__tag">ภาพประกอบ</figcaption>
    </figure>
  );
}
