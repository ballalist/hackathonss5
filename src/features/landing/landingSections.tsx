import type { ReactNode } from 'react';
import { parseHash } from '../../state/useHashRoute';
import { goToPanel } from './landingScroll';

/**
 * ส่วนของหน้าแรกที่เปิดตรงมาได้ด้วย #home/<id> เรียงตามลำดับบนหน้า
 * shortLabel คือชื่อที่แถบทางลัดแสดงบนมือถือซึ่งที่ไม่พอ ต้องเป็นส่วนต้นของ label เสมอ
 * เพราะโปรแกรมอ่านหน้าจออ่านชื่อเต็ม และคนที่สั่งงานด้วยเสียงพูดตามคำที่เห็นบนจอ (WCAG 2.5.3)
 */
export const LANDING_SECTIONS = [
  { id: 'rooms', label: 'ห้องประชุม', shortLabel: 'ห้อง' },
  { id: 'how', label: 'ขั้นตอนการจอง', shortLabel: 'ขั้นตอน' },
  { id: 'gallery', label: 'บรรยากาศ', shortLabel: 'บรรยากาศ' },
  { id: 'location', label: 'ที่ตั้งและเวลาทำการ', shortLabel: 'ที่ตั้ง' },
] as const;

export type LandingSectionId = (typeof LANDING_SECTIONS)[number]['id'];

/** id ของหัวข้อของส่วนนั้น เป็นทั้งชื่อของ section และจุดที่โฟกัสย้ายไปเมื่อเปิดส่วนนั้น */
export function sectionTitleId(section: LandingSectionId): string {
  return `home-${section}-title`;
}

/**
 * พาไปที่ส่วนที่ระบุ แล้วย้ายโฟกัสไปที่หัวข้อของส่วนนั้นเพื่อให้โปรแกรมอ่านหน้าจออ่านต่อจากตรงนั้น
 * หน้าเลื่อนไปที่ขอบบนของส่วน ซึ่งเป็นตำแหน่งเดียวกับจุดหยุดของการสแนป (ดู landingScroll.ts)
 * การเลื่อนแบบนุ่มนวลเป็นภาพเคลื่อนไหวอย่างหนึ่ง จึงใช้เฉพาะเมื่อหน้าแรกเปิดภาพเคลื่อนไหวอยู่ (ดู landingMotion.ts)
 */
export function showSection(section: string, smooth: boolean): void {
  const heading = document.getElementById(`home-${section}-title`);
  if (!heading) return;
  const isMotionOn = heading.closest('[data-motion]')?.getAttribute('data-motion') === 'on';
  const panel = heading.closest<HTMLElement>('[data-landing-panel]');
  if (panel) goToPanel(panel, smooth && isMotionOn);
  else heading.scrollIntoView({ block: 'start' });
  heading.focus({ preventScroll: true });
}

/** ลิงก์ไปยังส่วนหนึ่งของหน้าแรก */
export function SectionLink({
  section,
  className,
  isCurrent = false,
  children,
}: {
  section: LandingSectionId;
  className?: string;
  /** ผู้ใช้อยู่ที่ส่วนนี้ของหน้าอยู่แล้ว */
  isCurrent?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      className={className}
      href={`#home/${section}`}
      aria-current={isCurrent ? 'location' : undefined}
      onClick={() => {
        // กดลิงก์ของส่วนที่ hash ชี้อยู่แล้ว hash ไม่เปลี่ยน หน้าจึงไม่รู้ว่าต้องเลื่อน ต้องเลื่อนเอง
        if (parseHash(window.location.hash).section === section) showSection(section, true);
      }}
    >
      {children}
    </a>
  );
}

/**
 * หัวข้อของแต่ละส่วน: คำกำกับ หัวข้อ และคำอธิบายสั้น
 * หัวข้อวางบนพื้นหลังแสงสีโดยตรง จึงมีเงาเข้มรองอยู่ข้างหลัง (.landing-head) ให้อ่านได้ไม่ว่าแสงสีตรงนั้นจะสว่างแค่ไหน
 */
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
    <header className="landing-head">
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
