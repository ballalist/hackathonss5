import type { BusinessRules } from '../domain/businessRules';
import type { MinuteOfDay } from '../domain/types';
import { cx } from './cx';

interface TimeWindow {
  startMinute: MinuteOfDay;
  endMinute: MinuteOfDay;
}

interface DayTimelineProps {
  rules: BusinessRules;
  /** ช่วงที่มีการจองกันห้องอยู่ */
  busy: TimeWindow[];
  /** ช่วงที่ผู้ใช้กำลังเลือก และห้องรับช่วงนี้ได้หรือไม่ */
  selected?: (TimeWindow & { fits: boolean }) | null;
  /** คำอธิบายสำหรับโปรแกรมอ่านหน้าจอ เพราะแถบนี้สื่อด้วยภาพ */
  label: string;
}

/** แถบเวลาหนึ่งวันของห้องหนึ่งห้อง: ช่วงไม่ว่าง เวลาเตรียมห้อง และช่วงที่เลือก */
export function DayTimeline({ rules, busy, selected = null, label }: DayTimelineProps) {
  const dayLength = rules.closeMinute - rules.openMinute;
  const clamp = (minute: number) => Math.min(Math.max(minute, rules.openMinute), rules.closeMinute);
  const position = (window: TimeWindow) => {
    const start = clamp(window.startMinute);
    const end = clamp(window.endMinute);
    return {
      left: `${((start - rules.openMinute) / dayLength) * 100}%`,
      width: `${((end - start) / dayLength) * 100}%`,
    };
  };

  const hours: number[] = [];
  for (let minute = rules.openMinute; minute <= rules.closeMinute; minute += 60) {
    hours.push(minute);
  }

  return (
    <div className="timeline" role="img" aria-label={label}>
      <div className="timeline__track">
        {busy.map((window) => (
          <span key={`buffer-${window.startMinute}`}>
            <span
              className="timeline__buffer"
              style={position({
                startMinute: window.startMinute - rules.bufferMinutes,
                endMinute: window.endMinute + rules.bufferMinutes,
              })}
            />
            <span className="timeline__busy" style={position(window)} />
          </span>
        ))}
        {selected && (
          <span
            className={cx('timeline__selected', !selected.fits && 'timeline__selected--conflict')}
            style={position(selected)}
          />
        )}
      </div>
      <div className="timeline__scale" aria-hidden="true">
        {hours.map((minute) => (
          <span
            key={minute}
            className="timeline__tick"
            style={{ left: `${((minute - rules.openMinute) / dayLength) * 100}%` }}
          >
            {String(minute / 60).padStart(2, '0')}
          </span>
        ))}
      </div>
    </div>
  );
}
