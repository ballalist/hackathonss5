import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface EmptyStateProps {
  icon: IconName;
  title: string;
  description?: string;
  children?: ReactNode;
}

/** สถานะว่าง: บอกว่าทำไมไม่มีข้อมูล และเสนอสิ่งที่ทำต่อได้ */
export function EmptyState({ icon, title, description, children }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon">
        <Icon name={icon} size={24} />
      </span>
      <p className="empty-state__title">{title}</p>
      {description && <p className="empty-state__description">{description}</p>}
      {children && <div className="empty-state__actions">{children}</div>}
    </div>
  );
}
