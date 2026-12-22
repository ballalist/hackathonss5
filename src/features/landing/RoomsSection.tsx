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

/** การ์ดห้องเรียงสองคอลัมน์ตั้งแต่ 640 px และกว้างสุด 526 px เมื่อหน้าถึงความกว้างสูงสุด */
const ROOM_PHOTO_SIZES = '(min-width: 1120px) 526px, (min-width: 640px) 50vw, 100vw';

function RoomShowcaseCard({ room }: { room: Room }) {
  const photo = ROOM_PHOTOS[room.id];
  return (
    <article className="flex w-full flex-col overflow-hidden rounded-lg border border-line bg-white shadow-card">
      {photo && <PhotoFrame name={photo} sizes={ROOM_PHOTO_SIZES} className="aspect-[3/2]" />}
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <Keycap label={room.name} />
          <div className="min-w-0">
            <h3 className="text-lg font-semibold">ห้อง {room.name}</h3>
            <p className="text-sm text-ink-soft">{room.description}</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-y border-line py-3">
          <div>
            <dt className="text-xs text-ink-soft">รองรับ</dt>
            <dd className="flex items-center gap-1.5 font-semibold">
              <Icon name="users" size={16} />
              {room.capacity} คน
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">ราคา</dt>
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
    </article>
  );
}

/** ห้องทั้งหมดพร้อมความจุ ราคา และอุปกรณ์ ข้อมูลชุดเดียวกับที่หน้าจองใช้ */
export function RoomsSection() {
  return (
    <section className="landing-section" aria-labelledby={sectionTitleId('rooms')}>
      <div className="landing-container">
        <SectionHeader
          section="rooms"
          eyebrow="ห้องประชุม"
          title="เลือกห้องให้พอดีกับทีม"
          lead={describeRoomOffer(rooms, businessRules)}
        />
        <ul className="grid gap-5 sm:grid-cols-2">
          {rooms.map((room) => (
            <li key={room.id} className="flex">
              <RoomShowcaseCard room={room} />
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-col items-center gap-2 text-center">
          <a className="btn btn--cta landing-cta w-full xs:w-auto" href="#book">
            <Icon name="search" size={20} />
            ดูห้องว่างตามวันและเวลา
          </a>
          <p className="text-sm text-ink-soft">เลือกวันและเวลาก่อน ระบบจะบอกว่าห้องไหนว่าง</p>
        </div>
      </div>
    </section>
  );
}
