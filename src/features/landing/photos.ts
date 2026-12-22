/**
 * ภาพประกอบของหน้าแรก
 *
 * ทุกภาพมาจาก Pixabay (Pixabay Content License: ใช้ได้ฟรี ไม่บังคับให้เครดิต แต่ห้ามใช้ให้เข้าใจผิด)
 * จึงเป็นภาพประกอบ ไม่ใช่ภาพสถานที่จริงของร้าน และหน้าแรกเขียนกำกับไว้ให้ผู้ใช้เห็น
 * ไฟล์อยู่ใน src/assets/landing ภาพละสามขนาด สัดส่วน 3:2 ที่มาและขั้นตอนเตรียมไฟล์อยู่ใน docs/image-credits.md
 */

/** ความกว้างของไฟล์แต่ละขนาด (px) เบราว์เซอร์เลือกขนาดที่พอดีกับจอจาก srcset */
export const PHOTO_WIDTHS = [600, 900, 1200] as const;
export type PhotoWidth = (typeof PHOTO_WIDTHS)[number];

/** ขนาดของไฟล์ใหญ่สุด ใช้บอกสัดส่วนให้เบราว์เซอร์จองที่ไว้ก่อนภาพโหลด หน้าจึงไม่ขยับ */
export const PHOTO_SIZE = { width: 1200, height: 800 } as const;

interface PhotoInfo {
  /** คำอธิบายสิ่งที่เห็นในภาพ ใช้เป็น alt */
  description: string;
  /** ชื่อบัญชีผู้เผยแพร่ภาพบน Pixabay */
  author: string;
  /** หน้าของภาพบน Pixabay */
  sourceUrl: string;
}

const PHOTO_INFO = {
  /** ภาพพื้นหลังเต็มจอของส่วนแรก */
  hero: {
    description: 'ห้องประชุมเพดานสูง โต๊ะยาวกับเก้าอี้สีครีมเรียงสองฝั่ง ผนังกระจกสูงจรดเพดานเห็นท้องฟ้าและแนวเขา',
    author: 'StockSnap',
    sourceUrl: 'https://pixabay.com/photos/table-chairs-room-windows-glass-2577998/',
  },
  'room-tab': {
    description: 'ห้องประชุมขนาดเล็ก โต๊ะสีเข้มกับเก้าอี้ขาว 4 ตัว และไวท์บอร์ดบนผนัง',
    author: 'StockSnap',
    sourceUrl: 'https://pixabay.com/photos/architecture-building-infrastructure-2576907/',
  },
  'room-shift': {
    description: 'ห้องประชุมขนาดกลาง โต๊ะขาวกับเก้าอี้ขาว 6 ตัว และไวท์บอร์ดบนผนัง',
    author: 'Pexels',
    sourceUrl: 'https://pixabay.com/photos/chairs-table-empty-interior-design-2181977/',
  },
  'room-enter': {
    description: 'ห้องประชุมโต๊ะยาวสีขาว เก้าอี้สีเข้มเรียงสองฝั่ง ข้างหน้าต่างบานใหญ่สามบาน',
    author: 'Pexels',
    sourceUrl: 'https://pixabay.com/photos/chairs-empty-office-room-table-2181916/',
  },
  'room-ctrl': {
    description: 'ห้องประชุมขนาดใหญ่ โต๊ะต่อกันเป็นแนวยาว เก้าอี้สีกรมท่ารอบโต๊ะ มีจอและไวท์บอร์ดสองแผ่นบนผนัง',
    author: 'Pexels',
    sourceUrl: 'https://pixabay.com/photos/chairs-conference-room-contemporary-2181980/',
  },
  'space-lounge': {
    description: 'พื้นที่ส่วนกลาง มีโซฟาสีเทา โต๊ะประชุมสีขาว และหน้าต่างกรอบดำ',
    author: 'StockSnap',
    sourceUrl: 'https://pixabay.com/photos/interior-design-tables-chairs-2591355/',
  },
  'space-sofa': {
    description: 'มุมนั่งพัก โซฟาสีเทาสองตัวหันเข้าหากันบนพรมลายสี มีโต๊ะประชุมอยู่ด้านหลัง',
    author: 'StockSnap',
    sourceUrl: 'https://pixabay.com/photos/interior-design-tables-chairs-2591364/',
  },
  'space-skylight': {
    description: 'โต๊ะกลมสามชุดใต้ช่องแสงบนเพดาน พื้นไม้ลายก้างปลา',
    author: 'StockSnap',
    sourceUrl: 'https://pixabay.com/photos/interior-design-tables-chairs-2599130/',
  },
  'space-long-table': {
    description: 'ห้องประชุมโต๊ะยาวสีขาว มีต้นไม้กลางโต๊ะและโซฟาสีน้ำเงินริมผนัง',
    author: 'Pexels',
    sourceUrl: 'https://pixabay.com/photos/chairs-conference-room-contemporary-2181994/',
  },
  /** ภาพพื้นหลังของแถบปิดท้าย */
  closing: {
    description: 'ห้องประชุมโต๊ะยาวมองจากหัวโต๊ะ มีจอบนผนังด้านใน ผนังกระจกสีเขียวด้านซ้าย และหน้าต่างบานสูงด้านขวา',
    author: 'Pexels',
    sourceUrl: 'https://pixabay.com/photos/chairs-conference-room-long-table-1840377/',
  },
} satisfies Record<string, PhotoInfo>;

export type PhotoName = keyof typeof PHOTO_INFO;

export interface Photo extends PhotoInfo {
  name: PhotoName;
  /** ที่อยู่ของไฟล์แต่ละขนาดหลัง build */
  sources: Record<PhotoWidth, string>;
}

// Vite แทนที่ด้วยที่อยู่ของไฟล์หลัง build (ชื่อไฟล์มี hash จึงเก็บใน cache ได้ยาว)
const FILES = import.meta.glob<string>('../../assets/landing/*.webp', { eager: true, import: 'default' });

function sourcesOf(name: PhotoName): Record<PhotoWidth, string> {
  const fileOf = (width: PhotoWidth): string => {
    const url = FILES[`../../assets/landing/${name}-${width}.webp`];
    if (!url) throw new Error(`ไม่พบไฟล์ภาพ ${name}-${width}.webp ใน src/assets/landing`);
    return url;
  };
  return { 600: fileOf(600), 900: fileOf(900), 1200: fileOf(1200) };
}

export const PHOTO_NAMES = Object.keys(PHOTO_INFO) as PhotoName[];

export const PHOTOS: Record<PhotoName, Photo> = Object.fromEntries(
  PHOTO_NAMES.map((name) => [name, { name, ...PHOTO_INFO[name], sources: sourcesOf(name) }]),
) as Record<PhotoName, Photo>;

/** จำนวนไฟล์ภาพที่พบใน src/assets/landing (ชุดทดสอบใช้ตรวจว่าไม่มีไฟล์ที่ไม่ได้ใช้ค้างอยู่) */
export const PHOTO_FILE_COUNT = Object.keys(FILES).length;
