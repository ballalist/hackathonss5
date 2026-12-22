import { Icon } from '../../components/Icon';
import { BOOKING_STEPS, FEATURES } from './landingCopy';
import { SectionHeader, sectionTitleId } from './landingSections';

/** สามขั้นของการจอง แล้วตามด้วยปุ่มเริ่มจอง */
export function HowItWorksSection() {
  return (
    <section className="landing-section landing-section--card" aria-labelledby={sectionTitleId('how')}>
      <div className="landing-container">
        <SectionHeader
          section="how"
          eyebrow="ขั้นตอนการจอง"
          title={`จองได้ใน ${BOOKING_STEPS.length} ขั้นตอน`}
          lead="ไม่ต้องสมัครสมาชิก ใช้เพียงชื่อและเบอร์โทรของผู้จอง"
        />
        <ol className="grid gap-4 md:grid-cols-3 md:gap-5">
          {BOOKING_STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-4 rounded-lg border border-line bg-canvas p-4 sm:p-5 md:flex-col md:gap-3">
              <span className="landing-step__number" aria-hidden="true">
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="text-lg font-semibold">
                  <span className="visually-hidden">ขั้นที่ {index + 1}: </span>
                  {step.title}
                </h3>
                <p className="mt-1 text-ink-soft">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-col gap-3 xs:flex-row xs:flex-wrap xs:items-center">
          <a className="btn btn--cta landing-cta" href="#book">
            เริ่มจองเลย
            <Icon name="arrowRight" size={20} />
          </a>
          <a className="btn btn--ghost" href="#my-bookings">
            จองไว้แล้ว? ตรวจสถานะการจอง
          </a>
        </div>
      </div>
    </section>
  );
}

/** จุดเด่นของระบบจอง สี่ข้อ */
export function FeaturesSection() {
  return (
    <section className="landing-section" aria-labelledby="home-features-title">
      <div className="landing-container">
        <header className="mb-6 md:mb-8">
          <p className="landing-eyebrow">จุดเด่นของระบบจอง</p>
          <h2 id="home-features-title" className="landing-title">
            จองเองได้ รู้ผลทันที
          </h2>
        </header>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="rounded-lg border border-line bg-white p-4 shadow-card sm:p-5">
              <span className="landing-feature__icon">
                <Icon name={feature.icon} size={22} />
              </span>
              <h3 className="mt-3 text-lg font-semibold">{feature.title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{feature.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
