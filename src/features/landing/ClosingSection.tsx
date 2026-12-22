import { Icon } from '../../components/Icon';
import { shop } from '../../data/shop';
import { PHOTOS, PHOTO_NAMES } from './photos';

/** แถบปิดท้าย: ปุ่มจองห้องอีกครั้งสำหรับคนที่อ่านมาจนจบหน้า */
function BookingCallout() {
  return (
    <section className="landing-closing" aria-labelledby="home-closing-title">
      <div className="landing-container flex flex-col items-start gap-6 py-10 md:flex-row md:items-center md:justify-between md:py-14">
        <div className="min-w-0">
          <h2 id="home-closing-title" className="text-2xl font-bold md:text-3xl">
            พร้อมจองห้องแล้วใช่ไหม
          </h2>
          <p className="mt-2 max-w-[52ch] text-slate-300 md:text-lg">
            เลือกวันและเวลาที่ต้องการ ระบบแสดงห้องว่างพร้อมราคาให้ทันที
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 xs:w-auto xs:flex-row xs:flex-wrap md:flex-none">
          <a className="btn btn--cta landing-cta" href="#book">
            <Icon name="calendarPlus" size={20} />
            จองห้องประชุม
          </a>
          <a className="btn btn--secondary landing-cta" href="#my-bookings">
            ตรวจสถานะการจอง
          </a>
        </div>
      </div>
    </section>
  );
}

/** หมายเหตุของต้นแบบและเครดิตภาพ: บอกตรง ๆ ว่าข้อมูลไหนยังไม่ใช่ของจริง */
function PrototypeNote() {
  return (
    <section className="landing-container py-8 text-sm text-ink-soft" aria-labelledby="home-note-title">
      <h2 id="home-note-title" className="text-base font-semibold text-ink">
        เกี่ยวกับข้อมูลบนหน้านี้
      </h2>
      <p className="mt-1 max-w-[80ch]">
        หน้านี้เป็นส่วนหนึ่งของต้นแบบ จำนวนห้อง ราคา เวลาเปิดปิด และเงื่อนไขการจองเป็นสมมติฐานที่ยังรอร้านยืนยัน
        {shop.isSample && ' ที่ตั้งเป็นข้อมูลตัวอย่าง'} และภาพทั้งหมดเป็นภาพประกอบ ไม่ใช่ภาพสถานที่จริง
        ดูว่าข้อไหนร้านยืนยันแล้วและข้อไหนเป็นสมมติฐานได้ที่หน้า<a href="#rules">กติกา</a>
      </p>
      <details className="mt-3">
        {/* คง display เดิมของ summary ไว้ เพื่อให้มีลูกศรบอกว่ากดเปิดได้ ความสูงสำหรับนิ้วแตะได้จากระยะบนล่าง */}
        <summary className="cursor-pointer rounded py-2.5 font-semibold text-ink">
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
