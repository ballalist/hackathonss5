import { useLayoutEffect, useRef } from 'react';
import { LANDING_SECTIONS, SectionLink } from './landingSections';

/**
 * แถบทางลัดไปส่วนต่าง ๆ ของหน้าแรก: แผ่นกระจกทรงแคปซูลที่ลอยตามจอตลอดช่วงกลางของหน้า
 * (แนว Dock / Floating Navbar ของชุด component อย่าง Magic UI และ Aceternity UI เขียนเองด้วย CSS ของโปรเจกต์)
 *
 * - ลิงก์ของส่วนที่ผู้ใช้อยู่ตอนนี้มีแผ่นเน้นรองอยู่ข้างหลัง และมี aria-current="location" ให้โปรแกรมอ่านหน้าจอ
 *   แผ่นเน้นเป็นชิ้นเดียวที่เลื่อนไปหาลิงก์ จึงต้องวัดตำแหน่งของลิงก์ ถ้าวัดไม่ได้ ลิงก์ยังมีสีของตัวเองบอกสถานะ
 * - มือถือแสดงชื่อสั้นเพราะที่ไม่พอ โปรแกรมอ่านหน้าจออ่านชื่อเต็มเสมอ
 */
export function SectionDock({ activePanel }: { activePanel: string }) {
  const barRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return undefined;
    const placeMarker = () => {
      const current = bar.querySelector<HTMLElement>('[aria-current]');
      bar.style.setProperty('--dock-marker-opacity', current ? '1' : '0');
      if (!current) return;
      bar.style.setProperty('--dock-marker-x', `${current.offsetLeft}px`);
      bar.style.setProperty('--dock-marker-width', `${current.offsetWidth}px`);
    };
    placeMarker();
    if (typeof ResizeObserver === 'undefined') return undefined;
    // ความกว้างของลิงก์เปลี่ยนได้หลังวาดครั้งแรก (ฟอนต์โหลดเสร็จ จอเปลี่ยนขนาด ผู้ใช้ขยายตัวอักษร)
    const observer = new ResizeObserver(placeMarker);
    observer.observe(bar);
    bar.querySelectorAll('a').forEach((link) => observer.observe(link));
    return () => observer.disconnect();
  }, [activePanel]);

  return (
    <nav className="landing-dock" aria-label="ส่วนของหน้าแรก">
      <div ref={barRef} className="landing-glass landing-dock__bar">
        <span className="landing-dock__marker" aria-hidden="true" />
        <ul className="landing-dock__list">
          {LANDING_SECTIONS.map((section) => (
            <li key={section.id}>
              <SectionLink section={section.id} className="landing-jump" isCurrent={activePanel === section.id}>
                <span className="md:hidden" aria-hidden="true">
                  {section.shortLabel}
                </span>
                <span className="sr-only md:not-sr-only">{section.label}</span>
              </SectionLink>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
