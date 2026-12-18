import { cx } from '../../components/cx';
import { businessRules, getClosure } from '../../domain/businessRules';
import { addDays, describeDate, formatDateLong } from '../../domain/time';
import type { IsoDate } from '../../domain/types';

const QUICK_DATE_COUNT = 14;

interface DateChipsProps {
  selectedDate: IsoDate;
  today: IsoDate;
  onSelect: (date: IsoDate) => void;
}

/**
 * ปุ่มเลือกวันแบบปฏิทินย่อสองสัปดาห์ (7 คอลัมน์ วันในสัปดาห์เดียวกันอยู่แนวตั้งเดียวกัน)
 * วันปิดร้านเลือกไม่ได้และมีคำว่า "ปิด" กำกับ ใช้ radio จริงเพื่อให้ใช้แป้นลูกศรและโปรแกรมอ่านหน้าจอได้
 */
export function DateChips({ selectedDate, today, onSelect }: DateChipsProps) {
  const dates = Array.from({ length: QUICK_DATE_COUNT }, (_, index) => addDays(today, index));

  return (
    <div className="date-chips">
      {dates.map((date, index) => {
        const closed = getClosure(date, businessRules) !== null;
        const { weekdayShort, day, monthShort } = describeDate(date);
        return (
          <label key={date} className={cx('date-chip', closed && 'date-chip--closed')}>
            <input
              type="radio"
              name="search-date-chip"
              className="visually-hidden"
              value={date}
              checked={selectedDate === date}
              disabled={closed}
              onChange={() => onSelect(date)}
            />
            <span className="date-chip__face" aria-hidden="true">
              <span className="date-chip__weekday">{index === 0 ? 'วันนี้' : weekdayShort}</span>
              <span className="date-chip__day">{day}</span>
              <span className="date-chip__month">{closed ? 'ปิด' : monthShort}</span>
            </span>
            <span className="visually-hidden">
              {formatDateLong(date)}
              {closed ? ' ร้านปิด' : ''}
            </span>
          </label>
        );
      })}
    </div>
  );
}
