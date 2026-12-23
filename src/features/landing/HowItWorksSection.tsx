import { Icon } from '../../components/Icon';
import { BOOKING_STEPS, FEATURES } from './landingCopy';
import { SectionHeader, sectionTitleId } from './landingSections';

/** สามขั้นของการจอง เรียงเป็นเส้นเวลาในแผ่นกระจกแผ่นเดียว แล้วตามด้วยปุ่มเริ่มจอง */
function BookingSteps() {
  return (
    <section className="min-w-0" aria-labelledby={sectionTitleId('how')}>
      <SectionHeader
        section="how"
        eyebrow="ขั้นตอนการจอง"
        title={`จองได้ใน ${BOOKING_STEPS.length} ขั้นตอน`}
        lead="ไม่ต้องสมัครสมาชิก ใช้เพียงชื่อและเบอร์โทรของผู้จอง"
      />
      <ol className="landing-frost landing-steps landing-reveal">
        {BOOKING_STEPS.map((step, index) => (
          <li key={step.title} className="landing-step">
            <span className="landing-step__number" aria-hidden="true">
              {index + 1}
            </span>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold">
                <span className="visually-hidden">ขั้นที่ {index + 1}: </span>
                {step.title}
              </h3>
              <p className="mt-0.5 text-slate-200">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-col gap-3 xs:flex-row xs:flex-wrap xs:items-center">
        <a className="btn btn--cta landing-cta" href="#book">
          เริ่มจองเลย
          <Icon name="arrowRight" size={20} />
        </a>
        <a className="btn landing-cta landing-cta--frost" href="#my-bookings">
          จองไว้แล้ว? ตรวจสถานะการจอง
        </a>
      </div>
    </section>
  );
}

/** จุดเด่นของระบบจอง สี่ข้อ */
function Features() {
  return (
    <section className="min-w-0" aria-labelledby="home-features-title">
      <header className="landing-head">
        <p className="landing-eyebrow">จุดเด่นของระบบจอง</p>
        <h2 id="home-features-title" className="landing-title">
          จองเองได้ รู้ผลทันที
        </h2>
      </header>
      <ul className="grid gap-3 xs:grid-cols-2 lg:gap-4">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="landing-frost landing-feature landing-reveal">
            <span className="landing-feature__icon">
              <Icon name={feature.icon} size={22} />
            </span>
            <h3 className="mt-3 text-base font-semibold lg:text-lg">{feature.title}</h3>
            <p className="mt-1 text-sm text-slate-200">{feature.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * ขั้นตอนการจองกับจุดเด่นของระบบจอง อยู่ในส่วนเดียวกันของหน้า (จุดหยุดเดียวของการสแนป)
 * จอกว้างวางเคียงกันสองคอลัมน์ มือถือเรียงต่อกัน
 */
export function HowItWorksSection() {
  return (
    <div className="landing-panel" data-landing-panel="how">
      <div className="landing-container grid gap-10 md:grid-cols-2 md:gap-8 lg:gap-12">
        <BookingSteps />
        <Features />
      </div>
    </div>
  );
}
