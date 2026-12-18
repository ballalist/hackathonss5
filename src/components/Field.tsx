import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

/** attribute ที่ต้องกระจายลงบน input/select/textarea เพื่อผูกกับ label คำแนะนำ และข้อความผิดพลาด */
export interface FieldControlProps {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  errors?: string[];
  optional?: boolean;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/** ช่องกรอกหนึ่งช่อง: label อยู่บน คำแนะนำและข้อผิดพลาดอยู่ใต้ช่อง และผูกกันด้วย id */
export function Field({ id, label, hint, errors = [], optional = false, className, children }: FieldProps) {
  const hasErrors = errors.length > 0;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;
  const describedBy = [hasErrors ? errorId : undefined, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cx('field', hasErrors && 'field--invalid', className)}>
      <label className="field__label" htmlFor={id}>
        {label}
        {optional && <span className="field__optional"> (ไม่บังคับ)</span>}
      </label>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': hasErrors ? true : undefined })}
      {hint && (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      )}
      <FieldErrors id={errorId} errors={errors} />
    </div>
  );
}

/** รายการข้อผิดพลาดของช่อง คง element ไว้เสมอเพื่อให้ aria-live ประกาศเมื่อข้อความเปลี่ยน */
export function FieldErrors({ id, errors }: { id: string; errors: string[] }) {
  return (
    <div className="field__errors" id={id} aria-live="polite">
      {errors.map((message) => (
        <p key={message} className="field__error">
          <Icon name="alert" size={16} />
          <span>{message}</span>
        </p>
      ))}
    </div>
  );
}
