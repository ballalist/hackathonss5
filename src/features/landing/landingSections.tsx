import type { ReactNode } from 'react';
import { parseHash } from '../../state/useHashRoute';

/** ส่วนของหน้าแรกที่เปิดตรงมาได้ด้วย #home/<id> เรียงตามลำดับบนหน้า */
export const LANDING_SECTIONS = [
  { id: 'rooms', label: 'ห้องประชุม' },
  { id: 'how', label: 'ขั้นตอนการจอง' },
  { id: 'gallery', label: 'บรรยากาศ' },
  { id: 'location', label: 'ที่ตั้งและเวลาทำการ' },
] as const;

export type LandingSectionId = (typeof LANDING_SECTIONS)[number]['id'];

/** id ของหัวข้อของส่วนนั้น เป็นทั้งชื่อของ section และจุดที่หน้าเลื่อนไปหา */
export function sectionTitleId(section: LandingSectionId): string {
  return `home-${section}-title`;
}

/**
 * เลื่อนไปที่หัวข้อของส่วนที่ระบุ แล้วย้ายโฟกัสไปที่หัวข้อนั้นเพื่อให้โปรแกรมอ่านหน้าจออ่านต่อจากตรงนั้น
 * การเลื่อนแบบนุ่มนวลเป็นภาพเคลื่อนไหวอย่างหนึ่ง จึงใช้เฉพาะเมื่อหน้าแรกเปิดภาพเคลื่อนไหวอยู่ (ดู landingMotion.ts)
 */
export function showSection(section: string, smooth: boolean): void {
  const heading = document.getElementById(`home-${section}-title`);
  if (!heading) return;
  const isMotionOn = heading.closest('[data-motion]')?.getAttribute('data-motion') === 'on';
  heading.scrollIntoView({ block: 'start', behavior: smooth && isMotionOn ? 'smooth' : 'auto' });
  heading.focus({ preventScroll: true });
}

/** ลิงก์ไปยังส่วนหนึ่งของหน้าแรก */
export function SectionLink({
  section,
  className,
  children,
}: {
  section: LandingSectionId;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      className={className}
      href={`#home/${section}`}
      onClick={() => {
        // กดลิงก์ของส่วนที่ hash ชี้อยู่แล้ว hash ไม่เปลี่ยน หน้าจึงไม่รู้ว่าต้องเลื่อน ต้องเลื่อนเอง
        if (parseHash(window.location.hash).section === section) showSection(section, true);
      }}
    >
      {children}
    </a>
  );
}

/** หัวข้อของแต่ละส่วน: คำกำกับ หัวข้อ และคำอธิบายสั้น */
export function SectionHeader({
  section,
  eyebrow,
  title,
  lead,
  badge,
}: {
  section: LandingSectionId;
  eyebrow: string;
  title: string;
  lead?: ReactNode;
  /** ป้ายกำกับข้างหัวข้อ เช่น "ข้อมูลตัวอย่าง" */
  badge?: ReactNode;
}) {
  return (
    <header className="mb-6 md:mb-8">
      <p className="landing-eyebrow">{eyebrow}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 id={sectionTitleId(section)} tabIndex={-1} className="landing-title">
          {title}
        </h2>
        {badge}
      </div>
      {lead && <p className="landing-lead">{lead}</p>}
    </header>
  );
}
