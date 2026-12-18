import { Field, FieldErrors } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { rooms } from '../../data/rooms';
import {
  businessRules,
  lastOpenBookableDate,
  latestBookableDate,
  listDurations,
  listStartMinutes,
} from '../../domain/businessRules';
import { type RuleIssue, issuesForField } from '../../domain/bookingValidation';
import { formatDateMedium, formatDuration, formatHours, formatTime, formatTimeRange } from '../../domain/time';
import type { ShopDateTime, TimeSelection } from '../../domain/types';
import { DateChips } from './DateChips';

interface SearchPanelProps {
  selection: TimeSelection;
  attendeeCount: number;
  issues: RuleIssue[];
  now: ShopDateTime;
  onSelectionChange: (patch: Partial<TimeSelection>) => void;
  onAttendeeCountChange: (count: number) => void;
}

function messages(issues: RuleIssue[], field: RuleIssue['field']): string[] {
  return issuesForField(issues, field).map((item) => item.message);
}

/**
 * แผงเลือกวัน เวลา ระยะเวลา และจำนวนคน (ข้อมูลสามอย่างที่ลูกค้าแจ้งทาง LINE อยู่แล้ว: R01)
 * ตัวเลือกส่วนใหญ่จำกัดให้เลือกได้เฉพาะค่าที่ถูกกติกา ส่วนที่ยังผิดได้จะมีข้อความบอกใต้ช่องทันที
 */
export function SearchPanel({
  selection,
  attendeeCount,
  issues,
  now,
  onSelectionChange,
  onAttendeeCountChange,
}: SearchPanelProps) {
  const rules = businessRules;
  const lastDate = latestBookableDate(now.date, rules);
  const largestCapacity = Math.max(...rooms.map((room) => room.capacity));
  const safeCount = Number.isFinite(attendeeCount) ? attendeeCount : 0;
  const endMinute =
    selection.startMinute !== null && selection.durationMinutes !== null
      ? selection.startMinute + selection.durationMinutes
      : null;
  const durationErrors = messages(issues, 'duration');

  return (
    <form
      className="search-panel card"
      aria-labelledby="search-panel-title"
      noValidate
      onSubmit={(event) => event.preventDefault()}
    >
      <h3 className="card__title" id="search-panel-title">
        วัน เวลา และจำนวนคน
      </h3>

      <fieldset className="fieldset">
        <legend className="field__label">วันที่ใช้ห้อง</legend>
        <DateChips selectedDate={selection.date} today={now.date} onSelect={(date) => onSelectionChange({ date })} />
        <Field
          id="search-date"
          label="หรือเลือกจากปฏิทิน"
          hint={`จองล่วงหน้าได้ถึง ${formatDateMedium(lastOpenBookableDate(now.date, rules))}`}
          errors={messages(issues, 'date')}
        >
          {(control) => (
            <input
              {...control}
              className="input"
              type="date"
              min={now.date}
              max={lastDate}
              value={selection.date}
              onChange={(event) => onSelectionChange({ date: event.target.value })}
            />
          )}
        </Field>
      </fieldset>

      <div className="search-panel__row">
        <Field
          id="search-start"
          label="เวลาเริ่ม"
          hint={`เปิด ${formatTimeRange(rules.openMinute, rules.closeMinute)} น. เริ่มได้ทุก ${rules.slotMinutes} นาที`}
          errors={messages(issues, 'startTime')}
        >
          {(control) => (
            <select
              {...control}
              className="input"
              value={selection.startMinute ?? ''}
              onChange={(event) =>
                onSelectionChange({ startMinute: event.target.value === '' ? null : Number(event.target.value) })
              }
            >
              {selection.startMinute === null && <option value="">เลือกเวลา</option>}
              {listStartMinutes(rules).map((minute) => {
                const hasPassed = selection.date === now.date && minute <= now.minute;
                return (
                  <option key={minute} value={minute} disabled={hasPassed}>
                    {formatTime(minute)} น.{hasPassed ? ' (ผ่านแล้ว)' : ''}
                  </option>
                );
              })}
            </select>
          )}
        </Field>

        <Field
          id="search-attendees"
          label="จำนวนคน"
          hint={`ห้องใหญ่สุดรองรับ ${largestCapacity} คน`}
          errors={messages(issues, 'attendeeCount')}
        >
          {(control) => (
            <div className="stepper">
              <button
                type="button"
                className="stepper__button"
                aria-label="ลดจำนวนคน"
                disabled={safeCount <= 1}
                onClick={() => onAttendeeCountChange(Math.max(1, safeCount - 1))}
              >
                <Icon name="minus" />
              </button>
              <input
                {...control}
                className="input stepper__input"
                type="number"
                inputMode="numeric"
                min={1}
                max={largestCapacity}
                value={Number.isFinite(attendeeCount) ? attendeeCount : ''}
                onChange={(event) =>
                  onAttendeeCountChange(event.target.value === '' ? Number.NaN : Number(event.target.value))
                }
              />
              <button
                type="button"
                className="stepper__button"
                aria-label="เพิ่มจำนวนคน"
                disabled={safeCount >= largestCapacity}
                onClick={() => onAttendeeCountChange(Math.min(largestCapacity, safeCount + 1))}
              >
                <Icon name="plus" />
              </button>
            </div>
          )}
        </Field>
      </div>

      <fieldset
        className="fieldset"
        aria-describedby={durationErrors.length > 0 ? 'search-duration-error search-duration-hint' : 'search-duration-hint'}
      >
        <legend className="field__label">ระยะเวลา</legend>
        <div className="chip-row">
          {listDurations(rules).map((duration) => (
            <label key={duration} className="choice-chip">
              <input
                type="radio"
                name="search-duration"
                className="visually-hidden"
                value={duration}
                checked={selection.durationMinutes === duration}
                onChange={() => onSelectionChange({ durationMinutes: duration })}
              />
              <span className="choice-chip__face">{formatHours(duration)}</span>
            </label>
          ))}
        </div>
        <p className="field__hint" id="search-duration-hint">
          {endMinute !== null && `สิ้นสุด ${formatTime(endMinute)} น. · `}
          จองได้ครั้งละ {formatDuration(rules.minDurationMinutes)} ถึง {formatDuration(rules.maxDurationMinutes)}
        </p>
        <FieldErrors id="search-duration-error" errors={durationErrors} />
      </fieldset>
    </form>
  );
}
