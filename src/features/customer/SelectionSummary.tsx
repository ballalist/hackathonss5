import { Button } from '../../components/Button';
import { Keycap } from '../../components/Keycap';
import { businessRules } from '../../domain/businessRules';
import { type PriceQuote, formatBaht } from '../../domain/pricing';
import { formatDateLong, formatDuration, formatTimeRange } from '../../domain/time';
import type { ConfirmedTimeSelection, Room } from '../../domain/types';

interface SelectionSummaryProps {
  room: Room;
  selection: ConfirmedTimeSelection;
  attendeeCount: number;
  quote: PriceQuote;
  onEdit: () => void;
}

/** สรุปสิ่งที่ลูกค้าเลือกและราคา แสดงข้างฟอร์มตลอดขั้นกรอกข้อมูล */
export function SelectionSummary({ room, selection, attendeeCount, quote, onEdit }: SelectionSummaryProps) {
  const endMinute = selection.startMinute + selection.durationMinutes;
  const depositPercent = Math.round(businessRules.depositRate * 100);

  return (
    <aside className="summary-card card" aria-labelledby="summary-title">
      <h3 className="card__title" id="summary-title">
        สรุปการจอง
      </h3>

      <div className="summary-card__room">
        <Keycap label={room.name} />
        <div>
          <p className="summary-card__room-name">ห้อง {room.name}</p>
          <p className="summary-card__meta">รองรับ {room.capacity} คน</p>
        </div>
      </div>

      <dl className="detail-list detail-list--compact">
        <div className="detail-list__row">
          <dt>วันที่</dt>
          <dd>{formatDateLong(selection.date)}</dd>
        </div>
        <div className="detail-list__row">
          <dt>เวลา</dt>
          <dd>
            {formatTimeRange(selection.startMinute, endMinute)} น. ({formatDuration(selection.durationMinutes)})
          </dd>
        </div>
        <div className="detail-list__row">
          <dt>จำนวนคน</dt>
          <dd>{attendeeCount} คน</dd>
        </div>
      </dl>

      <dl className="price-table">
        <div className="price-table__row">
          <dt>
            ค่าห้อง {formatBaht(room.pricePerHour)} × {formatDuration(selection.durationMinutes)}
          </dt>
          <dd>{formatBaht(quote.total)}</dd>
        </div>
        {quote.deposit > 0 && (
          <>
            <div className="price-table__row">
              <dt>มัดจำ {depositPercent}% เมื่อร้านยืนยัน</dt>
              <dd>{formatBaht(quote.deposit)}</dd>
            </div>
            <div className="price-table__row">
              <dt>ชำระที่ร้านวันใช้ห้อง</dt>
              <dd>{formatBaht(quote.total - quote.deposit)}</dd>
            </div>
          </>
        )}
        <div className="price-table__row price-table__row--total">
          <dt>รวมทั้งหมด</dt>
          <dd>{formatBaht(quote.total)}</dd>
        </div>
      </dl>

      <Button variant="secondary" icon="arrowLeft" onClick={onEdit}>
        แก้ไขเวลาหรือห้อง
      </Button>
    </aside>
  );
}
