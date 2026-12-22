import { useMemo } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import { businessRules } from '../../domain/businessRules';
import { buildStaffQueue } from '../../domain/staffBoard';
import { useBookingData } from '../../state/BookingDataProvider';
import { useNow } from '../../state/ClockProvider';
import { useSignedInStaff } from '../../state/staffSession';
import type { Route } from '../../state/useHashRoute';

interface NavItem {
  route: Route;
  label: string;
  /** ส่วนท้ายของชื่อที่แถบล่างของมือถือไม่แสดง (ที่ไม่พอเมื่อมี 5 เมนูบนจอ 320 px) โปรแกรมอ่านหน้าจอยังอ่านชื่อเต็ม */
  labelTail?: string;
  icon: IconName;
  /** แสดงเฉพาะในแถบล่างของมือถือ บนจอกว้างชื่อร้านที่มุมซ้ายทำหน้าที่นี้แทน */
  mobileOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { route: 'home', label: 'หน้าแรก', icon: 'home', mobileOnly: true },
  { route: 'book', label: 'จองห้อง', icon: 'calendarPlus' },
  { route: 'my-bookings', label: 'การจอง', labelTail: 'ของฉัน', icon: 'ticket' },
  { route: 'staff', label: 'พนักงาน', icon: 'briefcase' },
  { route: 'rules', label: 'กติกา', icon: 'book' },
];

/**
 * แถบบนของแอป: ชื่อร้านและเมนูหลัก เมนูพนักงานแสดงจำนวนงานที่รอจัดการให้ผู้ที่เข้าสู่ระบบแล้วเท่านั้น
 * เมนูหลักอยู่ที่นี่ที่เดียว: มือถือแสดงเป็นแถบล่างที่ตรึงกับจอ จอกว้างแสดงในแถบบน (จัดด้วย CSS)
 * ทุกเมนูมีไอคอนคู่กับชื่อ ไอคอนเป็นของตกแต่ง ชื่อเมนูคือสิ่งที่โปรแกรมอ่านหน้าจออ่าน
 * ชื่อร้านพากลับหน้าแรกเสมอ และกดเมนูของหน้าที่เปิดอยู่ซ้ำจะเลื่อนกลับไปต้นหน้า
 */
export function AppHeader({ route }: { route: Route }) {
  const { bookings } = useBookingData();
  const now = useNow();
  const isStaffSignedIn = useSignedInStaff() !== null;
  const queueCount = useMemo(() => buildStaffQueue(bookings, now, businessRules).length, [bookings, now]);
  // ลิงก์ไปหน้าที่เปิดอยู่ไม่ทำให้ hash เปลี่ยน จึงเลื่อนกลับต้นหน้าเอง
  const backToTopIfCurrent = (target: Route) => {
    if (target === route) window.scrollTo(0, 0);
  };

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <a
          className="brand"
          href="#home"
          aria-label="SPACEBAR หน้าแรก"
          aria-current={route === 'home' ? 'page' : undefined}
          onClick={() => backToTopIfCurrent('home')}
        >
          <span className="brand__name">SPACEBAR</span>
          <span className="brand__bar" aria-hidden="true" />
        </a>
        <nav className="app-nav" aria-label="เมนูหลัก">
          <ul className="app-nav__list">
            {NAV_ITEMS.map((item) => (
              <li key={item.route} className={item.mobileOnly ? 'app-nav__item--mobile' : undefined}>
                <a
                  className="app-nav__link"
                  href={`#${item.route}`}
                  aria-current={route === item.route ? 'page' : undefined}
                  onClick={() => backToTopIfCurrent(item.route)}
                >
                  <span className="app-nav__icon">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <span className="app-nav__label">
                    {item.label}
                    {item.labelTail && <span className="sr-only md:not-sr-only">{item.labelTail}</span>}
                  </span>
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
