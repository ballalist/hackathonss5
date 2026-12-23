import { type ComponentType, useEffect, useRef } from 'react';
import { cx } from './components/cx';
import { BookingPage } from './features/customer/BookingPage';
import { MyBookingsPage } from './features/customer/MyBookingsPage';
import { LandingPage } from './features/landing/LandingPage';
import { RulesPage } from './features/rules/RulesPage';
import { AppFooter } from './features/shell/AppFooter';
import { AppHeader } from './features/shell/AppHeader';
import { ConnectionNotice } from './features/shell/ConnectionNotice';
import { DemoNotice } from './features/shell/DemoNotice';
import { StaffArea } from './features/staff/StaffArea';
import { BookingDataProvider } from './state/BookingDataProvider';
import { type BookingDraft, BookingDraftProvider } from './state/BookingDraftProvider';
import { ClockProvider } from './state/ClockProvider';
import { bookingGateway } from './state/dataSource';
import { useSignedInStaff } from './state/staffSession';
import { ToastProvider } from './state/ToastProvider';
import { type Route, useHashRoute, useHashSection } from './state/useHashRoute';

const PAGES: Record<Route, { title: string; Component: ComponentType }> = {
  home: { title: 'ห้องประชุมให้เช่ารายชั่วโมง', Component: LandingPage },
  book: { title: 'จองห้องประชุม', Component: BookingPage },
  'my-bookings': { title: 'การจองของฉัน', Component: MyBookingsPage },
  staff: { title: 'หน้าพนักงาน', Component: StaffArea },
  rules: { title: 'กติกาและที่มา', Component: RulesPage },
};

/** หน้าที่แสดงห้องว่างหรือรายการจอง ต้องบอกผู้ใช้เมื่อข้อมูลบนจออาจไม่ล่าสุด */
const LIVE_DATA_ROUTES: ReadonlySet<Route> = new Set<Route>(['book', 'my-bookings', 'staff']);

function AppShell() {
  const route = useHashRoute();
  const section = useHashSection();
  const isStaffSignedIn = useSignedInStaff() !== null;
  const mainRef = useRef<HTMLElement>(null);
  const shownRoute = useRef(route);
  const { Component } = PAGES[route];
  // ที่อยู่ของหน้าพนักงานแสดงฟอร์มเข้าสู่ระบบจนกว่าจะเข้าสู่ระบบ ชื่อแท็บจึงต้องบอกตามสิ่งที่แสดงอยู่
  const title = route === 'staff' && !isStaffSignedIn ? 'เข้าสู่ระบบพนักงาน' : PAGES[route].title;

  useEffect(() => {
    document.title = `${title} · SPACEBAR`;
    if (shownRoute.current === route) return;
    shownRoute.current = route;
    // หน้าที่เปิดมาที่ส่วนย่อย (เช่น #home/location) เลื่อนและย้ายโฟกัสไปที่ส่วนนั้นเอง
    if (section) return;
    // เปลี่ยนหน้าแล้วพาโฟกัสไปที่เนื้อหาหลัก เพื่อให้ผู้ใช้คีย์บอร์ดไม่ต้องไล่ผ่านเมนูซ้ำ
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [route, title, section]);

  return (
    // หน้าแรกใช้โทนเข้มทั้งหน้า แถบบนและแถบเมนูล่างจึงเป็นแผ่นกระจกรมควันบนหน้านั้น (ดู shell.css)
    <div className={cx('app', route === 'home' && 'app--home')}>
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          // ไม่ให้ hash เปลี่ยน เพราะ hash ใช้เลือกหน้า
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        ข้ามไปเนื้อหาหลัก
      </a>
      <AppHeader route={route} />
      <DemoNotice />
      {LIVE_DATA_ROUTES.has(route) && <ConnectionNotice />}
      {/* หน้าแรกมีส่วนที่พื้นเต็มความกว้างจอ จึงจัดความกว้างของเนื้อหาเองในแต่ละส่วน */}
      <main id="main" ref={mainRef} tabIndex={-1} className={cx('app__main', route === 'home' && 'app__main--bleed')}>
        <Component />
      </main>
      <AppFooter />
    </div>
  );
}

export function App({ initialDraft }: { initialDraft: BookingDraft }) {
  return (
    <ClockProvider>
      <ToastProvider>
        <BookingDataProvider gateway={bookingGateway}>
          <BookingDraftProvider initialDraft={initialDraft}>
            <AppShell />
          </BookingDraftProvider>
        </BookingDataProvider>
      </ToastProvider>
    </ClockProvider>
  );
}
