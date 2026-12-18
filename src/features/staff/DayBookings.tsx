import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { businessRules, getClosure } from '../../domain/businessRules';
import { type DisplayStatus, getDisplayStatus } from '../../domain/bookingStatus';
import { normalizePhone } from '../../domain/bookingValidation';
import { formatDateLong, formatDateMedium } from '../../domain/time';
import type { Booking, IsoDate, ShopDateTime } from '../../domain/types';
import { useExportRows } from '../../platform/exportRows';
import { toExportRow } from './bookingExport';
import type { BookingActionHandlers } from './BookingRowActions';
import { BookingTable } from './BookingTable';

type StatusFilter = 'all' | 'pending' | 'confirmed' | 'checked_in' | 'closed';

const FILTERS: Array<{ value: StatusFilter; label: string; matches: (status: DisplayStatus) => boolean }> = [
  { value: 'all', label: 'ทั้งหมด', matches: () => true },
  { value: 'pending', label: 'รอยืนยัน', matches: (status) => status === 'pending' },
  { value: 'confirmed', label: 'ยืนยันแล้ว', matches: (status) => status === 'confirmed' },
  { value: 'checked_in', label: 'เช็กอินแล้ว', matches: (status) => status === 'checked_in' },
  {
    value: 'closed',
    label: 'ปิดรายการ',
    matches: (status) => status === 'completed' || status === 'cancelled' || status === 'no_show',
  },
];

function matchesQuery(booking: Booking, query: string): boolean {
  const text = query.trim().toLowerCase();
  if (text === '') return true;
  const digits = normalizePhone(text);
  return (
    booking.customer.name.toLowerCase().includes(text) ||
    booking.id.toLowerCase().includes(text) ||
    (digits !== '' && booking.customer.phone.includes(digits))
  );
}

interface DayBookingsProps extends BookingActionHandlers {
  date: IsoDate;
  bookings: Booking[];
  now: ShopDateTime;
  onCreate: () => void;
}

const TABLE_ID = 'day-booking-table';

/** รายการจองของวันที่เลือก พร้อมตัวกรองตามสถานะและช่องค้นหา */
export function DayBookings({ date, bookings, now, onCreate, onAction, onOpenDetail }: DayBookingsProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const statuses = useMemo(
    () => new Map(bookings.map((booking) => [booking.id, getDisplayStatus(booking, now)])),
    [bookings, now],
  );
  const countFor = (candidate: (typeof FILTERS)[number]) =>
    bookings.filter((booking) => candidate.matches(statuses.get(booking.id) ?? booking.status)).length;

  const activeFilter = FILTERS.find((candidate) => candidate.value === filter) ?? FILTERS[0];
  const visibleBookings = bookings.filter(
    (booking) => activeFilter.matches(statuses.get(booking.id) ?? booking.status) && matchesQuery(booking, query),
  );
  const isClosedDay = getClosure(date, businessRules) !== null;
  // ข้อความสถานะว่างต้องพูดถึงวันที่กำลังดู ซึ่งอาจไม่ใช่วันนี้
  const dayLabel = date === now.date ? 'วันนี้' : ` ${formatDateMedium(date)}`;
  const clearFilters = () => {
    setFilter('all');
    setQuery('');
  };

  // ส่งออกหน้าแล้วต้องได้รายการของวันครบทุกแถว ไม่ใช่เฉพาะแถวที่ผ่านตัวกรองอยู่
  useExportRows(`#${TABLE_ID}`, () => bookings.map((booking) => toExportRow(booking, now)));

  return (
    <section className="day-bookings" aria-labelledby="day-bookings-title">
      <div className="table-toolbar">
        <h3 className="section-title" id="day-bookings-title">
          รายการจอง ({bookings.length})
        </h3>
        <fieldset className="filter-chips">
          <legend className="visually-hidden">กรองตามสถานะ</legend>
          {FILTERS.map((candidate) => (
            <label key={candidate.value} className="choice-chip choice-chip--sm">
              <input
                type="radio"
                name="status-filter"
                className="visually-hidden"
                value={candidate.value}
                checked={filter === candidate.value}
                onChange={() => setFilter(candidate.value)}
              />
              <span className="choice-chip__face">
                {candidate.label} <span className="choice-chip__count">{countFor(candidate)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="table-toolbar__search">
          <label className="visually-hidden" htmlFor="booking-search">
            ค้นหาชื่อ เบอร์โทร หรือรหัสการจอง
          </label>
          <input
            id="booking-search"
            className="input input--compact"
            type="search"
            placeholder="ค้นหาชื่อ เบอร์โทร หรือรหัส"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      <p className="visually-hidden" role="status">
        แสดง {visibleBookings.length} จาก {bookings.length} รายการ
      </p>

      {bookings.length === 0 && (
        <EmptyState
          icon="calendar"
          title={isClosedDay ? `ร้านปิด${dayLabel} ไม่มีรายการจอง` : `ยังไม่มีรายการจอง${dayLabel}`}
          description={isClosedDay ? undefined : 'ทุกห้องว่างทั้งวัน บันทึกรายการเมื่อลูกค้าทักมาทาง LINE หรือมาที่หน้าร้าน'}
        >
          {!isClosedDay && (
            <Button icon="plus" onClick={onCreate}>
              บันทึกการจองใหม่
            </Button>
          )}
        </EmptyState>
      )}

      {bookings.length > 0 && visibleBookings.length === 0 && (
        <EmptyState icon="search" title="ไม่พบรายการที่ตรงกับตัวกรอง" description="ลองเปลี่ยนสถานะหรือคำค้นหา">
          <Button onClick={clearFilters}>ล้างตัวกรอง</Button>
        </EmptyState>
      )}

      {visibleBookings.length > 0 && (
        <BookingTable
          id={TABLE_ID}
          bookings={visibleBookings}
          now={now}
          caption={`รายการจอง ${formatDateLong(date)}`}
          onAction={onAction}
          onOpenDetail={onOpenDetail}
        />
      )}
    </section>
  );
}
