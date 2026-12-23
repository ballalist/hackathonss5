import type { PointerEvent } from 'react';
import { Icon } from '../../components/Icon';
import { Keycap } from '../../components/Keycap';
import { rooms } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import { formatBaht } from '../../domain/pricing';
import type { Room } from '../../domain/types';
import { PhotoFrame } from './LandingPhoto';
import { describeRoomOffer } from './landingCopy';
import { SectionHeader, sectionTitleId } from './landingSections';
import type { PhotoName } from './photos';

/** ภาพประกอบของแต่ละห้อง ห้องที่ไม่มีในรายการนี้แสดงการ์ดโดยไม่มีภาพ */
const ROOM_PHOTOS: Record<string, PhotoName> = {
  tab: 'room-tab',
  shift: 'room-shift',
  enter: 'room-enter',
  ctrl: 'room-ctrl',
};

/**
 * ความกว้างของภาพในการ์ดห้อง: จอกว้างเรียงสี่การ์ดในแถวเดียว (ภาพกว้างสุด 253 px)
 * แท็บเล็ตเรียงสองคอลัมน์โดยภาพอยู่ทางซ้ายของการ์ด (ราวหนึ่งในห้าของจอ) จอเล็กกว่านั้นภาพกว้างเท่าการ์ด
 */
const ROOM_PHOTO_SIZES = '(min-width: 1024px) 253px, (min-width: 768px) 21vw, (min-width: 640px) 50vw, 100vw';

/**
 * แสงที่ตามตัวชี้บนการ์ดห้อง (แนว Magic Card / Card Spotlight): บอก CSS ว่าตัวชี้อยู่ตรงไหนของการ์ด
 * แสงเป็นของตกแต่ง วาดและเปิดปิดด้วย CSS ทั้งหมด (.landing-spot ใน landing.css และ landing-effects.css)
 */
function trackPointer(event: PointerEvent<HTMLElement>) {
  if (event.pointerType === 'touch' || !(event.target instanceof Element)) return;
  const card = event.target.closest<HTMLElement>('.landing-spot');
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--spot-x', `${event.clientX - box.left}px`);
  card.style.setProperty('--spot-y', `${event.clientY - box.top}px`);
}

function RoomShowcaseCard({ room }: { room: Room }) {
  const photo = ROOM_PHOTOS[room.id];
  return (
    <article className="landing-frost landing-room landing-spot md:max-lg:flex-row">
      {photo && (
        <PhotoFrame
          name={photo}
          sizes={ROOM_PHOTO_SIZES}
          className="landing-photo--pan aspect-[3/2] md:max-lg:aspect-auto md:max-lg:w-[42%] md:max-lg:flex-none"
        />
      )}
      <div className="landing-room__body">
        <div className="flex items-center gap-3">
          <Keycap label={room.name} />
          <h3 className="min-w-0 text-lg font-semibold">ห้อง {room.name}</h3>
        </div>
        <p className="text-sm text-slate-200">{room.description}</p>
        <dl className="mt-auto grid grid-cols-2 gap-3 border-y border-frost-line py-3">
          <div>
            <dt className="text-xs text-slate-200">รองรับ</dt>
            <dd className="flex items-center gap-1.5 font-semibold">
              <Icon name="users" size={16} />
              {room.capacity} คน
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-200">ราคา</dt>
            <dd className="font-semibold">
              <span className="nowrap">{formatBaht(room.pricePerHour)} / ชม.</span>
            </dd>
          </div>
        </dl>
        <ul className="tag-list" aria-label={`อุปกรณ์ในห้อง ${room.name}`}>
          {room.amenities.map((amenity) => (
            <li key={amenity} className="tag">
              {amenity}
            </li>
          ))}
        </ul>
      </div>
      <span className="landing-spot__light" aria-hidden="true" />
    </article>
  );
}

/** ห้องทั้งหมดพร้อมความจุ ราคา และอุปกรณ์ ข้อมูลชุดเดียวกับที่หน้าจองใช้ */
export function RoomsSection() {
  return (
    <section className="landing-panel" data-landing-panel="rooms" aria-labelledby={sectionTitleId('rooms')}>
      {/* ลำดับในโค้ดคือ หัวข้อ → ห้อง → ปุ่มจอง ซึ่งเป็นลำดับที่อ่านและที่มือถือแสดง
          จอกว้างย้ายกล่องปุ่มจองขึ้นไปอยู่ข้างหัวข้อด้วย CSS เพื่อให้ทั้งส่วนพอดีหนึ่งจอ */}
      <div className="landing-container landing-rooms-layout">
        <SectionHeader
          section="rooms"
          eyebrow="ห้องประชุม"
          title="เลือกห้องให้พอดีกับทีม"
          lead={describeRoomOffer(rooms, businessRules)}
        />
        <ul className="landing-rooms" onPointerMove={trackPointer}>
          {rooms.map((room) => (
            <li key={room.id} className="landing-reveal landing-reveal--tilt flex">
              <RoomShowcaseCard room={room} />
            </li>
          ))}
        </ul>
        <div className="landing-frost landing-callout">
          <p className="text-sm text-slate-200">เลือกวันและเวลาก่อน ระบบจะบอกว่าห้องไหนว่าง</p>
          <a className="btn btn--cta landing-cta w-full" href="#book">
            <Icon name="search" size={20} />
            ดูห้องว่างตามวันและเวลา
          </a>
        </div>
      </div>
    </section>
  );
}
