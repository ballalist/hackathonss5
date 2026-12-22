import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import { mapDirectionsUrl, mapPlaceUrl, shop } from '../../data/shop';
import { businessRules, isOpenAt } from '../../domain/businessRules';
import { useNow } from '../../state/ClockProvider';
import { describeOpeningHours } from './landingCopy';
import { SectionHeader, sectionTitleId } from './landingSections';
import { ShopMap } from './ShopMap';

function InfoRow({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="landing-info__icon">
        <Icon name={icon} size={20} />
      </span>
      <div className="min-w-0">
        <h3 className="text-base font-semibold">{title}</h3>
        {children}
      </div>
    </div>
  );
}

/** ลิงก์ที่เปิด Google Maps ในแท็บใหม่ บอกผู้ใช้ทั้งด้วยไอคอนและข้อความสำหรับโปรแกรมอ่านหน้าจอ */
function MapLink({ href, icon, className, children }: { href: string; icon: IconName; className: string; children: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      <Icon name={icon} size={18} />
      {children}
      <span className="visually-hidden"> (เปิดในแท็บใหม่)</span>
    </a>
  );
}

/** ที่ตั้ง เวลาทำการ ช่องทางติดต่อ และแผนที่ */
export function LocationSection() {
  const now = useNow();
  const openingHours = describeOpeningHours(businessRules, now.date);
  const isOpenNow = isOpenAt(now, businessRules);

  return (
    <section className="landing-section" aria-labelledby={sectionTitleId('location')}>
      <div className="landing-container">
        <SectionHeader
          section="location"
          eyebrow="เดินทางมาร้าน"
          title="ที่ตั้งและเวลาทำการ"
          badge={shop.isSample && <span className="badge badge--pending">ข้อมูลตัวอย่าง</span>}
          lead={
            shop.isSample
              ? 'ที่ตั้งด้านล่างเป็นข้อมูลตัวอย่างของต้นแบบ ยังไม่ใช่ที่อยู่จริงของร้าน'
              : 'ที่อยู่ เวลาทำการ และแผนที่สำหรับเดินทางมาร้าน'
          }
        />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="landing-reveal flex flex-col gap-5 rounded-lg border border-line bg-white p-4 shadow-card sm:p-6">
            <InfoRow icon="mapPin" title="ที่อยู่">
              <address className="not-italic text-ink-soft">
                {shop.name}
                {shop.addressLines.map((addressLine) => (
                  <span key={addressLine} className="block">
                    {addressLine}
                  </span>
                ))}
              </address>
              <p className="mt-1 text-sm text-ink-soft">{shop.landmark}</p>
            </InfoRow>
            <InfoRow icon="clock" title="เวลาทำการ">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-soft">
                <span className="nowrap">เปิด {openingHours.hours}</span>
                <span className={isOpenNow ? 'flag flag--ok' : 'flag flag--muted'}>
                  {isOpenNow ? 'เปิดอยู่ตอนนี้' : 'ปิดอยู่ตอนนี้'}
                </span>
              </p>
              <p className="text-ink-soft">{openingHours.weeklyClosure}</p>
              {openingHours.upcomingClosures.length > 0 && (
                <div className="mt-1.5 text-sm text-ink-soft">
                  <p className="font-medium text-ink">วันหยุดพิเศษ</p>
                  <ul>
                    {openingHours.upcomingClosures.map((closure) => (
                      <li key={closure}>{closure}</li>
                    ))}
                  </ul>
                </div>
              )}
            </InfoRow>
            <InfoRow icon="message" title="ติดต่อร้าน">
              <p className="text-ink-soft">{shop.contact}</p>
            </InfoRow>
            <div className="mt-auto flex flex-col gap-2.5 border-t border-line pt-5 xs:flex-row xs:flex-wrap">
              <MapLink href={mapPlaceUrl(shop)} icon="externalLink" className="btn btn--primary">
                เปิดใน Google Maps
              </MapLink>
              <MapLink href={mapDirectionsUrl(shop)} icon="navigation" className="btn btn--secondary">
                ขอเส้นทาง
              </MapLink>
            </div>
          </div>
          <ShopMap place={shop} />
        </div>
      </div>
    </section>
  );
}
