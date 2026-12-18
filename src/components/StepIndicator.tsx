import { cx } from './cx';
import { Icon } from './Icon';

interface StepIndicatorProps {
  steps: string[];
  /** ลำดับของขั้นที่กำลังทำ (เริ่มจาก 0) ใส่ค่าเท่ากับจำนวนขั้นเมื่อเสร็จทุกขั้น */
  current: number;
  label: string;
}

/** แถบลำดับขั้น ใช้บอกทั้งขั้นตอนการจอง และความคืบหน้าของรายการจอง */
export function StepIndicator({ steps, current, label }: StepIndicatorProps) {
  return (
    <ol className="steps" aria-label={label}>
      {steps.map((stepLabel, index) => {
        const isDone = index < current;
        const isCurrent = index === current;
        return (
          <li
            key={stepLabel}
            className={cx('steps__item', isDone && 'steps__item--done', isCurrent && 'steps__item--current')}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <span className="steps__number" aria-hidden="true">
              {isDone ? <Icon name="check" size={14} /> : index + 1}
            </span>
            <span className="steps__label">
              {stepLabel}
              {isDone && <span className="visually-hidden"> (เสร็จแล้ว)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
