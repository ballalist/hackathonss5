import { Icon } from '../../components/Icon';
import { rooms } from '../../data/rooms';
import { PhotoFrame } from './LandingPhoto';
import { listHeroStats } from './landingCopy';
import { LANDING_SECTIONS, SectionLink } from './landingSections';

/** ภาพของส่วนแรกกว้างครึ่งหน้าตั้งแต่แท็บเล็ตขึ้นไป และเต็มความกว้างบนมือถือ */
const HERO_PHOTO_SIZES = '(min-width: 1120px) 512px, (min-width: 768px) 46vw, 100vw';

/** ส่วนแรกของหน้า: บอกว่าที่นี่คืออะไร ปุ่มไปจองห้อง และทางลัดไปส่วนอื่นของหน้า */
export function HeroSection() {
  return (
    <section className="border-b border-line bg-white" aria-labelledby="home-title">
      <div className="landing-container pb-5 pt-8 md:pb-6 md:pt-12 lg:pt-16">
        <div className="grid items-center gap-8 md:grid-cols-2 lg:gap-12">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-sm font-semibold text-primary-800">
              <Icon name="clock" size={16} />
              ห้องประชุมให้เช่ารายชั่วโมง
            </p>
            <h1 id="home-title" className="landing-hero__title">
              ห้องประชุมพร้อมใช้ จองเองได้ในไม่กี่นาที
            </h1>
            <p className="mt-3 max-w-[52ch] text-lg text-ink-soft">
              เลือกวัน เวลา และจำนวนคน ระบบแสดงห้องที่ว่างพร้อมราคาให้ทันที ส่งคำขอแล้วรอร้านยืนยัน
            </p>
            <div className="mt-6 flex flex-col gap-3 xs:flex-row xs:flex-wrap">
              <a className="btn btn--cta landing-cta" href="#book">
                <Icon name="calendarPlus" size={20} />
                จองห้องประชุม
              </a>
              <SectionLink section="rooms" className="btn btn--secondary landing-cta">
                ดูห้องทั้งหมด
              </SectionLink>
            </div>
            <ul className="mt-8 grid grid-cols-3 divide-x divide-line border-t border-line pt-5" aria-label="ข้อมูลโดยย่อ">
              {listHeroStats(rooms).map((stat) => (
                <li key={stat.label} className="flex min-w-0 flex-col px-3 first:pl-0 last:pr-0 sm:px-5">
                  <strong className="whitespace-nowrap text-lg font-bold tabular-nums xs:text-xl sm:text-2xl">
                    {stat.value}
                  </strong>
                  <span className="text-xs text-ink-soft sm:text-sm">{stat.label}</span>
                </li>
              ))}
            </ul>
          </div>
          <PhotoFrame
            name="hero"
            priority
            sizes={HERO_PHOTO_SIZES}
            className="aspect-[3/2] rounded-xl shadow-raised md:aspect-[4/3]"
          />
        </div>
        <nav className="mt-8 border-t border-line pt-4 md:mt-12" aria-label="ส่วนของหน้าแรก">
          <ul className="flex flex-wrap gap-2">
            {LANDING_SECTIONS.map((section) => (
              <li key={section.id}>
                <SectionLink section={section.id} className="landing-jump">
                  {section.label}
                </SectionLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}
