import { type ComponentType, useEffect, useRef } from 'react';
import { BookingPage } from './features/customer/BookingPage';
import { MyBookingsPage } from './features/customer/MyBookingsPage';
import { RulesPage } from './features/rules/RulesPage';
import { AppFooter } from './features/shell/AppFooter';
import { AppHeader } from './features/shell/AppHeader';
import { SimulatedClockNotice } from './features/shell/SimulatedClockNotice';
import { StaffArea } from './features/staff/StaffArea';
import { BookingDataProvider } from './state/BookingDataProvider';
import { type BookingDraft, BookingDraftProvider } from './state/BookingDraftProvider';
import { ClockProvider } from './state/ClockProvider';
import { bookingApi } from './state/services';
import { useSignedInStaff } from './state/staffSession';
import { ToastProvider } from './state/ToastProvider';
import { type Route, useHashRoute } from './state/useHashRoute';

const PAGES: Record<Route, { title: string; Component: ComponentType }> = {
  book: { title: 'จองห้องประชุม', Component: BookingPage },
  'my-bookings': { title: 'การจองของฉัน', Component: MyBookingsPage },
  staff: { title: 'หน้าพนักงาน', Component: StaffArea },
  rules: { title: 'กติกาและที่มา', Component: RulesPage },
};

function AppShell() {
  const route = useHashRoute();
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
    // เปลี่ยนหน้าแล้วพาโฟกัสไปที่เนื้อหาหลัก เพื่อให้ผู้ใช้คีย์บอร์ดไม่ต้องไล่ผ่านเมนูซ้ำ
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [route, title]);

  return (
    <div className="app">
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
      <SimulatedClockNotice />
      <main id="main" ref={mainRef} tabIndex={-1} className="app__main">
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
        <BookingDataProvider api={bookingApi}>
          <BookingDraftProvider initialDraft={initialDraft}>
            <AppShell />
          </BookingDraftProvider>
        </BookingDataProvider>
      </ToastProvider>
    </ClockProvider>
  );
}
