import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { businessRules, getClosure } from '../../domain/businessRules';
import { addDays, formatDateLong, isValidIsoDate } from '../../domain/time';
import type { IsoDate } from '../../domain/types';

interface DayNavigatorProps {
  date: IsoDate;
  today: IsoDate;
  onChange: (date: IsoDate) => void;
}

/** เลือกวันที่ของตารางห้องและรายการจอง */
export function DayNavigator({ date, today, onChange }: DayNavigatorProps) {
  const closure = getClosure(date, businessRules);

  return (
    <div className="day-nav">
      <div className="day-nav__label">
        <h2 className="day-nav__title" id="day-title">
          {formatDateLong(date)}
        </h2>
        {date === today && <span className="flag flag--info">วันนี้</span>}
        {closure && (
          <span className="flag flag--muted">{closure.kind === 'special' ? `ร้านปิด (${closure.label})` : 'ร้านปิด'}</span>
        )}
      </div>

      <div className="day-nav__controls">
        <button
          type="button"
          className="icon-button icon-button--bordered"
          aria-label="วันก่อนหน้า"
          onClick={() => onChange(addDays(date, -1))}
        >
          <Icon name="chevronLeft" />
        </button>
        <Button size="sm" disabled={date === today} onClick={() => onChange(today)}>
          วันนี้
        </Button>
        <button
          type="button"
          className="icon-button icon-button--bordered"
          aria-label="วันถัดไป"
          onClick={() => onChange(addDays(date, 1))}
        >
          <Icon name="chevronRight" />
        </button>
        <label className="visually-hidden" htmlFor="day-nav-date">
          ไปยังวันที่
        </label>
        <input
          id="day-nav-date"
          className="input input--compact"
          type="date"
          value={date}
          onChange={(event) => {
            if (isValidIsoDate(event.target.value)) onChange(event.target.value);
          }}
        />
      </div>
    </div>
  );
}
