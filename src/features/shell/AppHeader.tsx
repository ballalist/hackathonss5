import { useMemo } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import { businessRules } from '../../domain/businessRules';
import { buildStaffQueue } from '../../domain/staffBoard';
import { useBookingData } from '../../state/BookingDataProvider';
import { useNow } from '../../state/ClockProvider';
import { useSignedInStaff } from '../../state/staffSession';
import type { Route } from '../../state/useHashRoute';

const NAV_ITEMS: Array<{ route: Route; label: string; icon: IconName }> = [
  { route: 'book', label: 'จองห้อง', icon: 'calendarPlus' },
  { route: 'my-bookings', label: 'การจองของฉัน', icon: 'ticket' },
  { route: 'staff', label: 'พนักงาน', icon: 'briefcase' },
  { route: 'rules', label: 'กติกา', icon: 'book' },
];

/**
 * แถบบนของแอป: ชื่อร้านและเมนูหลัก เมนูพนักงานแสดงจำนวนงานที่รอจัดการให้ผู้ที่เข้าสู่ระบบแล้วเท่านั้น
 * เมนูหลักอยู่ที่นี่ที่เดียว: มือถือแสดงเป็นแถบล่างที่ตรึงกับจอ จอกว้างแสดงในแถบบน (จัดด้วย CSS)
 * ทุกเมนูมีไอคอนคู่กับชื่อ ไอคอนเป็นของตกแต่ง ชื่อเมนูคือสิ่งที่โปรแกรมอ่านหน้าจออ่าน
 */
export function AppHeader({ route }: { route: Route }) {
  const { bookings } = useBookingData();
  const now = useNow();
  const isStaffSignedIn = useSignedInStaff() !== null;
  const queueCount = useMemo(() => buildStaffQueue(bookings, now, businessRules).length, [bookings, now]);

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <a className="brand" href="#book" aria-label="SPACEBAR ไปหน้าจองห้อง">
          <span className="brand__name">SPACEBAR</span>
          <span className="brand__bar" aria-hidden="true" />
        </a>
        <nav className="app-nav" aria-label="เมนูหลัก">
          <ul className="app-nav__list">
            {NAV_ITEMS.map((item) => (
              <li key={item.route}>
                <a
                  className="app-nav__link"
                  href={`#${item.route}`}
                  aria-current={route === item.route ? 'page' : undefined}
                >
                  <span className="app-nav__icon">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <span className="app-nav__label">{item.label}</span>
                  {item.route === 'staff' && isStaffSignedIn && queueCount > 0 && (
                    <span className="app-nav__count">
                      {queueCount}
                      <span className="visually-hidden"> รายการรอจัดการ</span>
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
