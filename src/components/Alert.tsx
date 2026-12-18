import { type ReactNode, forwardRef } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';

type AlertTone = 'info' | 'success' | 'warning' | 'error';

const TONE_ICONS: Record<AlertTone, IconName> = {
  info: 'info',
  success: 'checkCircle',
  warning: 'alert',
  error: 'alert',
};

interface AlertProps {
  tone: AlertTone;
  title?: string;
  children?: ReactNode;
  /** ปุ่มหรือลิงก์ที่ช่วยให้ผู้ใช้ไปต่อได้ */
  actions?: ReactNode;
  className?: string;
}

/**
 * กล่องข้อความแจ้งสถานะ ข้อผิดพลาดใช้ role="alert" เพื่อให้โปรแกรมอ่านหน้าจออ่านทันที
 * รับ ref ได้ เพื่อย้ายโฟกัสมาที่ข้อความหลังส่งฟอร์มไม่สำเร็จ
 */
export const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert(
  { tone, title, children, actions, className },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cx('alert', `alert--${tone}`, className)}
      role={tone === 'error' ? 'alert' : 'status'}
      tabIndex={-1}
    >
      <Icon name={TONE_ICONS[tone]} size={20} />
      <div className="alert__body">
        {title && <p className="alert__title">{title}</p>}
        {children && <div className="alert__text">{children}</div>}
        {actions && <div className="alert__actions">{actions}</div>}
      </div>
    </div>
  );
});
