import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';

/** cta = ปุ่มที่พาลูกค้าไปสู่การจอง (เลือกห้อง ส่งคำขอจอง) มีได้แบบเดียวต่อหนึ่งขั้น */
type ButtonVariant = 'primary' | 'cta' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  /** แสดงตัวหมุนและปิดการกดซ้ำระหว่างรอผล */
  loading?: boolean;
  icon?: IconName;
  /** ปุ่มหลักเต็มความกว้างและสูงกว่าปุ่มทั่วไป */
  wide?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  wide = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('btn', `btn--${variant}`, size === 'sm' && 'btn--sm', wide && 'btn--wide', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
    </button>
  );
}
