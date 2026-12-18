import { type DisplayStatus, STATUS_LABELS } from '../domain/bookingStatus';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';

const STATUS_ICONS: Record<DisplayStatus, IconName> = {
  pending: 'hourglass',
  confirmed: 'check',
  checked_in: 'enter',
  completed: 'checkCircle',
  cancelled: 'ban',
  no_show: 'userX',
};

/** ป้ายสถานะการจอง ใช้ทั้งสี ไอคอน และข้อความ เพื่อไม่ให้ความหมายขึ้นกับสีอย่างเดียว */
export function StatusBadge({ status, large = false }: { status: DisplayStatus; large?: boolean }) {
  return (
    <span className={cx('badge', `badge--${status}`, large && 'badge--lg')}>
      <Icon name={STATUS_ICONS[status]} size={large ? 18 : 14} />
      {STATUS_LABELS[status]}
    </span>
  );
}
