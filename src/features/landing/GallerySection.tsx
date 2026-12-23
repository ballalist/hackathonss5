import { cx } from '../../components/cx';
import { PhotoFrame } from './LandingPhoto';
import { SectionHeader, sectionTitleId } from './landingSections';
import type { PhotoName } from './photos';

/** ช่องกว้าง: เต็มแถวบนมือถือ และ 7 ใน 12 คอลัมน์บนจอกว้าง */
const WIDE = {
  className: 'col-span-2 md:col-span-7',
  sizes: '(min-width: 1120px) 620px, (min-width: 768px) 58vw, 100vw',
};

/** ช่องแคบ: ครึ่งแถวบนมือถือ และ 5 ใน 12 คอลัมน์บนจอกว้าง */
const NARROW = {
  className: 'md:col-span-5',
  sizes: '(min-width: 1120px) 440px, (min-width: 768px) 42vw, 50vw',
};

/** สลับช่องกว้างกับช่องแคบเป็นสองแถว */
const GALLERY: Array<{ photo: PhotoName; className: string; sizes: string }> = [
  { photo: 'space-lounge', ...WIDE },
  { photo: 'space-sofa', ...NARROW },
  { photo: 'space-skylight', ...NARROW },
  { photo: 'space-long-table', ...WIDE },
];

/**
 * ภาพบรรยากาศ จัดเป็นตาราง ไม่มีภาพเลื่อนอัตโนมัติ (ภาพขยับตามการเลื่อนของผู้ใช้เท่านั้น)
 * แต่ละภาพอยู่ในกรอบกระจก จอกว้างกำหนดความสูงของแถวจากความสูงของจอ ทั้งส่วนจึงพอดีหนึ่งจอ (landing.css)
 */
export function GallerySection() {
  return (
    <section className="landing-panel" data-landing-panel="gallery" aria-labelledby={sectionTitleId('gallery')}>
      <div className="landing-container">
        <SectionHeader
          section="gallery"
          eyebrow="บรรยากาศ"
          title="พื้นที่สว่าง โปร่ง เหมาะกับการประชุม"
          lead="ภาพชุดนี้เป็นภาพประกอบจาก Pixabay ใช้แทนภาพถ่ายจริงของร้านระหว่างที่ระบบยังเป็นต้นแบบ"
        />
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-12 md:gap-4">
          {GALLERY.map((item) => (
            <li key={item.photo} className={cx('landing-frost landing-frame landing-unveil min-w-0', item.className)}>
              <PhotoFrame
                name={item.photo}
                sizes={item.sizes}
                className="landing-frame__photo landing-photo--pan aspect-[3/2] md:aspect-auto"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
