import { useEffect, useRef } from 'react';
import { useHashSection } from '../../state/useHashRoute';
import { ClosingSection } from './ClosingSection';
import { GallerySection } from './GallerySection';
import { HeroSection } from './HeroSection';
import { FeaturesSection, HowItWorksSection } from './HowItWorksSection';
import { useLandingMotion } from './landingMotion';
import { showSection } from './landingSections';
import { LocationSection } from './LocationSection';
import { RoomsSection } from './RoomsSection';

/**
 * หน้าแรกของเว็บ (landing): แนะนำร้าน ห้อง ขั้นตอนการจอง บรรยากาศ และที่ตั้ง โดยมีปุ่มไปหน้าจองเป็นระยะ
 *
 * ลำดับของส่วนตามรูปแบบ "Funnel (3-Step Conversion)" ของสกิล ui-ux-pro-max:
 * ส่วนแรก → สามขั้นตอน → ปุ่มหลักปิดท้าย และแต่ละช่วงมีปุ่มย่อยของตัวเอง
 * โครงของหน้า (ภาพนำ บริการเป็นการ์ด แกลเลอรี ที่ตั้งพร้อมแผนที่) ดูแนวจากเว็บสนามกีฬาที่ผู้พัฒนาให้เป็นตัวอย่าง
 *
 * ทุกส่วนเปิดตรงมาได้ด้วย #home/<ชื่อส่วน> เช่น #home/location
 *
 * ภาพเคลื่อนไหวทั้งหมดของหน้า (ดู landing-effects.css) ทำงานเมื่อ data-motion="on" เท่านั้น
 * ปุ่มในส่วนแรกสลับค่านี้ และผู้ที่ตั้งระบบให้ลดการเคลื่อนไหวไม่เห็นภาพเคลื่อนไหวเลย
 */
export function LandingPage() {
  const section = useHashSection();
  const isOpening = useRef(true);
  const [isMotionOn, toggleMotion] = useLandingMotion();

  useEffect(() => {
    // เปิดหน้ามาที่ส่วนย่อยโดยตรง: ไปที่ส่วนนั้นทันที ส่วนการกดลิงก์ภายในหน้า เลื่อนให้เห็นว่ายังอยู่หน้าเดิม
    const smooth = !isOpening.current;
    isOpening.current = false;
    if (section) showSection(section, smooth);
  }, [section]);

  return (
    <div className="landing" data-motion={isMotionOn ? 'on' : 'off'}>
      {/* แถบบอกว่าเลื่อนมาถึงไหนของหน้าแล้ว เป็นของตกแต่ง แสดงเฉพาะเบราว์เซอร์ที่ผูกการเคลื่อนไหวกับการเลื่อนด้วย CSS ได้ */}
      <div className="landing-progress" aria-hidden="true" />
      <HeroSection isMotionOn={isMotionOn} onToggleMotion={toggleMotion} />
      <RoomsSection />
      <HowItWorksSection />
      <FeaturesSection />
      <GallerySection />
      <LocationSection />
      <ClosingSection />
    </div>
  );
}
