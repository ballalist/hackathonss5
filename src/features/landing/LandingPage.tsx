import { useEffect, useRef } from 'react';
import { useHashSection } from '../../state/useHashRoute';
import { ClosingSection } from './ClosingSection';
import { GallerySection } from './GallerySection';
import { HeroSection } from './HeroSection';
import { HowItWorksSection } from './HowItWorksSection';
import { LandingBackdrop } from './LandingBackdrop';
import { useLandingMotion } from './landingMotion';
import { useLandingScroll } from './landingScroll';
import { showSection } from './landingSections';
import { LocationSection } from './LocationSection';
import { RoomsSection } from './RoomsSection';
import { SectionDock } from './SectionDock';

/**
 * หน้าแรกของเว็บ (landing): แนะนำร้าน ห้อง ขั้นตอนการจอง บรรยากาศ และที่ตั้ง โดยมีปุ่มไปหน้าจองเป็นระยะ
 *
 * ลำดับของส่วนตามรูปแบบ "Funnel (3-Step Conversion)" ของสกิล ui-ux-pro-max:
 * ส่วนแรก → สามขั้นตอน → ปุ่มหลักปิดท้าย และแต่ละช่วงมีปุ่มย่อยของตัวเอง
 * โครงของหน้า (ภาพนำ บริการเป็นการ์ด แกลเลอรี ที่ตั้งพร้อมแผนที่) ดูแนวจากเว็บสนามกีฬาที่ผู้พัฒนาให้เป็นตัวอย่าง
 *
 * หน้าแบ่งเป็นส่วน (data-landing-panel) ที่แต่ละส่วนสูงอย่างน้อยหนึ่งจอบนจอกว้าง
 * - ส่วนแรกและแถบปิดท้ายใช้ภาพถ่ายเป็นพื้นหลัง ข้อความอยู่บนแผ่นกระจกรมควัน (.landing-glass)
 * - ช่วงกลาง (.landing-flow) ใช้พื้นหลังแสงสีที่อยู่นิ่งกับจอ การ์ดเป็นแผ่นกระจกฝ้า (.landing-frost)
 *   และมีแถบทางลัดลอยตามจอ บอกว่าตอนนี้อยู่ส่วนไหน
 * ทุกส่วนเปิดตรงมาได้ด้วย #home/<ชื่อส่วน> เช่น #home/location
 *
 * ภาพเคลื่อนไหวทั้งหมดของหน้า (landing-effects.css) การเลื่อนแบบนุ่มนวล และการสแนปทีละส่วน (landingScroll.ts)
 * ทำงานเมื่อ data-motion="on" เท่านั้น ปุ่มในส่วนแรกสลับค่านี้ และผู้ที่ตั้งระบบให้ลดการเคลื่อนไหวเริ่มต้นด้วยหน้านิ่ง
 */
export function LandingPage() {
  const section = useHashSection();
  const isOpening = useRef(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const [isMotionOn, toggleMotion] = useLandingMotion();
  const activePanel = useLandingScroll(rootRef, isMotionOn);

  useEffect(() => {
    // เปิดหน้ามาที่ส่วนย่อยโดยตรง: ไปที่ส่วนนั้นทันที ส่วนการกดลิงก์ภายในหน้า เลื่อนให้เห็นว่ายังอยู่หน้าเดิม
    const smooth = !isOpening.current;
    isOpening.current = false;
    if (section) showSection(section, smooth);
  }, [section]);

  return (
    <div ref={rootRef} className="landing" data-motion={isMotionOn ? 'on' : 'off'}>
      {/* แถบบอกว่าเลื่อนมาถึงไหนของหน้าแล้ว เป็นของตกแต่ง แสดงเฉพาะเบราว์เซอร์ที่ผูกการเคลื่อนไหวกับการเลื่อนด้วย CSS ได้ */}
      <div className="landing-progress" aria-hidden="true" />
      <HeroSection isMotionOn={isMotionOn} onToggleMotion={toggleMotion} />
      <div className="landing-flow">
        <LandingBackdrop />
        <SectionDock activePanel={activePanel} />
        <RoomsSection />
        <HowItWorksSection />
        <GallerySection />
        <LocationSection />
      </div>
      <ClosingSection />
    </div>
  );
}
