import { Icon } from '../../components/Icon';
import { shop } from '../../data/shop';
import { LandingPhoto } from './LandingPhoto';
import { PHOTOS, PHOTO_NAMES } from './photos';

/** ภาพพื้นหลังของแถบปิดท้ายถูกครอบให้เต็มแถบ บนมือถือแถบสูงกว่าสัดส่วนของภาพ ภาพจึงกว้างกว่าจอ */
const CLOSING_PHOTO_SIZES = '(min-width: 768px) 100vw, 200vw';

/**
 * แถบปิดท้าย: ปุ่มจองห้องอีกครั้งสำหรับคนที่อ่านมาจนจบหน้า
 * ใช้ภาพห้องประชุมเป็นพื้นหลังแบบเดียวกับส่วนแรก ข้อความอยู่บนแผ่นกระจกเช่นกัน
 * สูงเต็มหนึ่งจอ และเป็นจุดหยุดสุดท้ายของการสแนปก่อนถึงท้ายหน้า
 */
function BookingCallout() {
  return (
    <section className="landing-closing" data-landing-panel="closing" aria-labelledby="home-closing-title">
      <div className="landing-container landing-closing__layout">
        <div className="landing-glass landing-closing__card">
          <div className="min-w-0">
            <h2 id="home-closing-title" className="landing-closing__title">
              พร้อมจองห้องแล้วใช่ไหม
            </h2>
            <p className="landing-closing__lead">เลือกวันและเวลาที่ต้องการ ระบบแสดงห้องว่างพร้อมราคาให้ทันที</p>
          </div>
          <div className="landing-closing__actions">
            <a className="btn btn--cta landing-cta landing-cta--glow" href="#book">
              <Icon name="calendarPlus" size={20} />
              จองห้องประชุม
            </a>
            <a className="btn landing-cta landing-cta--glass" href="#my-bookings">
              ตรวจสถานะการจอง
            </a>
          </div>
        </div>
      </div>
      <figure className="landing-photo landing-closing__stage">
        <div className="landing-closing__media">
          <LandingPhoto name="closing" sizes={CLOSING_PHOTO_SIZES} className="landing-closing__image" />
        </div>
        <span className="landing-closing__veil" aria-hidden="true" />
        <figcaption className="landing-photo__tag landing-closing__tag">ภาพประกอบ</figcaption>
      </figure>
    </section>
  );
}

/**
 * หมายเหตุของต้นแบบและเครดิตภาพ: บอกตรง ๆ ว่าข้อมูลไหนยังไม่ใช่ของจริง
 * พื้นสีเข้มต่อจากแถบปิดท้าย หน้าแรกจึงเป็นโทนเดียวกันตั้งแต่ต้นจนถึงส่วนท้ายของเว็บ
 */
function PrototypeNote() {
  return (
    <section className="landing-note" aria-labelledby="home-note-title">
      <div className="landing-container py-8 text-sm">
        <h2 id="home-note-title" className="text-base font-semibold text-white">
          เกี่ยวกับข้อมูลบนหน้านี้
        </h2>
        <p className="mt-1 max-w-[80ch]">
          หน้านี้เป็นส่วนหนึ่งของต้นแบบ จำนวนห้อง ราคา เวลาเปิดปิด และเงื่อนไขการจองเป็นสมมติฐานที่ยังรอร้านยืนยัน
          {shop.isSample && ' ที่ตั้งเป็นข้อมูลตัวอย่าง'} และภาพทั้งหมดเป็นภาพประกอบ ไม่ใช่ภาพสถานที่จริง
          ดูว่าข้อไหนร้านยืนยันแล้วและข้อไหนเป็นสมมติฐานได้ที่หน้า<a href="#rules">กติกา</a>
        </p>
        <details className="mt-3">
          {/* คง display เดิมของ summary ไว้ เพื่อให้มีลูกศรบอกว่ากดเปิดได้ ความสูงสำหรับนิ้วแตะได้จากระยะบนล่าง */}
          <summary className="cursor-pointer rounded py-2.5 font-semibold text-white">
            เครดิตภาพ ({PHOTO_NAMES.length} ภาพจาก Pixabay)
          </summary>
          <ul className="plain-list mt-1 flex flex-col gap-1">
            {PHOTO_NAMES.map((name) => {
              const photo = PHOTOS[name];
              return (
                <li key={name}>
                  <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {photo.description}
                    <span className="visually-hidden"> (เปิดหน้าของภาพบน Pixabay ในแท็บใหม่)</span>
                  </a>{' '}
                  ภาพโดย {photo.author}
                </li>
              );
            })}
          </ul>
        </details>
      </div>
    </section>
  );
}

export function ClosingSection() {
  return (
    <>
      <BookingCallout />
      <PrototypeNote />
    </>
  );
}
