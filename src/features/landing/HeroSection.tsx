import { Icon } from '../../components/Icon';
import { rooms } from '../../data/rooms';
import { LandingPhoto } from './LandingPhoto';
import { listHeroStats } from './landingCopy';
import { LANDING_SECTIONS, SectionLink } from './landingSections';

/**
 * ภาพพื้นหลังถูกครอบให้เต็มส่วนแรก: จอที่กว้างกว่าสัดส่วน 3:2 ของภาพ ภาพกว้างเท่าจอ
 * ส่วนจอที่สูงกว่านั้น (มือถือแนวตั้ง) ภาพกว้างราว 1.5 เท่าของความสูงจอ เบราว์เซอร์ใช้ค่านี้เลือกไฟล์จาก srcset
 */
const HERO_PHOTO_SIZES = '(min-aspect-ratio: 3/2) 100vw, 150vh';

interface HeroSectionProps {
  isMotionOn: boolean;
  onToggleMotion: () => void;
}

/**
 * ส่วนแรกของหน้า: ภาพห้องประชุมเต็มจอเป็นพื้นหลัง บอกว่าที่นี่คืออะไร และปุ่มไปจองห้อง
 *
 * ข้อความทุกส่วนอยู่บนแผ่นกระจก (.landing-glass) ซึ่งมีชั้นสีเข้มทึบพอให้อ่านได้ ไม่ว่าภาพข้างหลังตรงนั้นจะสว่างแค่ไหน
 * ชั้นตกแต่ง (แสงสีและชั้นคลุมภาพ) อยู่ในกรอบของภาพและซ่อนจากโปรแกรมอ่านหน้าจอ
 * ทางลัดไปส่วนอื่นของหน้าอยู่ในแถบถัดจากส่วนแรก
 */
export function HeroSection({ isMotionOn, onToggleMotion }: HeroSectionProps) {
  return (
    <>
      <section className="landing-hero" aria-labelledby="home-title">
        <div className="landing-container landing-hero__layout">
          <div className="landing-glass landing-hero__card">
            <p className="landing-hero__pill">
              <Icon name="clock" size={16} />
              ห้องประชุมให้เช่ารายชั่วโมง
            </p>
            <h1 id="home-title" className="landing-hero__title">
              <span className="block">ห้องประชุมพร้อมใช้</span>{' '}
              <span className="landing-hero__accent">จองเองได้ในไม่กี่นาที</span>
            </h1>
            <p className="landing-hero__lead">
              เลือกวัน เวลา และจำนวนคน ระบบแสดงห้องที่ว่างพร้อมราคาให้ทันที ส่งคำขอแล้วรอร้านยืนยัน
            </p>
            <div className="landing-hero__actions">
              <a className="btn btn--cta landing-cta landing-cta--glow" href="#book">
                <Icon name="calendarPlus" size={20} />
                จองห้องประชุม
              </a>
              <SectionLink section="rooms" className="btn landing-cta landing-cta--glass">
                ดูห้องทั้งหมด
              </SectionLink>
            </div>
          </div>
          <ul className="landing-hero__stats" aria-label="ข้อมูลโดยย่อ">
            {listHeroStats(rooms).map((stat) => (
              <li key={stat.label} className="landing-glass landing-hero__stat">
                <strong className="landing-hero__stat-value">{stat.value}</strong>
                <span className="landing-hero__stat-label">{stat.label}</span>
              </li>
            ))}
          </ul>
        </div>
        <figure className="landing-photo landing-hero__stage">
          <div className="landing-hero__media">
            <LandingPhoto name="hero" priority sizes={HERO_PHOTO_SIZES} className="landing-hero__image" />
          </div>
          <span className="landing-hero__veil" aria-hidden="true" />
          <span className="landing-hero__aurora" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <figcaption className="landing-photo__tag landing-hero__tag">ภาพประกอบ</figcaption>
        </figure>
        <button type="button" className="landing-motion-toggle" onClick={onToggleMotion}>
          <Icon name={isMotionOn ? 'pause' : 'play'} size={16} />
          {isMotionOn ? 'หยุดภาพเคลื่อนไหว' : 'เล่นภาพเคลื่อนไหว'}
        </button>
      </section>
      <nav className="landing-dock" aria-label="ส่วนของหน้าแรก">
        <ul className="landing-dock__list">
          {LANDING_SECTIONS.map((section) => (
            <li key={section.id}>
              <SectionLink section={section.id} className="landing-jump">
                {section.label}
              </SectionLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
