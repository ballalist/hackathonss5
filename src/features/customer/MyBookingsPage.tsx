import { type FormEvent, useMemo, useState } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Field } from '../../components/Field';
import { getDisplayStatus } from '../../domain/bookingStatus';
import type { Booking, ShopDateTime } from '../../domain/types';
import { toApiError } from '../../services/apiError';
import { useBookingData } from '../../state/BookingDataProvider';
import { useNow } from '../../state/ClockProvider';
import { rememberBooking, useRememberedBookingIds } from '../../state/rememberedBookings';
import { useToast } from '../../state/ToastProvider';
import { BookingStatusCard } from './BookingStatusCard';

type LookupState =
  | { phase: 'idle' }
  | { phase: 'searching' }
  | { phase: 'not_found' }
  | { phase: 'error'; message: string };

/** รายการที่ยังต้องติดตามขึ้นก่อน เรียงตามวันและเวลา */
function sortForCustomer(bookings: Booking[], now: ShopDateTime): Booking[] {
  const isClosed = (booking: Booking) => {
    const status = getDisplayStatus(booking, now);
    return status === 'completed' || status === 'cancelled' || status === 'no_show';
  };
  return [...bookings].sort(
    (a, b) =>
      Number(isClosed(a)) - Number(isClosed(b)) ||
      a.date.localeCompare(b.date) ||
      a.startMinute - b.startMinute,
  );
}

function LookupForm() {
  const { findBooking } = useBookingData();
  const showToast = useToast();
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [lookup, setLookup] = useState<LookupState>({ phase: 'idle' });

  const codeErrors = hasSubmitted && code.trim() === '' ? ['กรอกรหัสการจอง เช่น SB-7K2Q'] : [];
  const phoneErrors = hasSubmitted && phone.trim() === '' ? ['กรอกเบอร์โทรที่ใช้จอง'] : [];

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setHasSubmitted(true);
    if (code.trim() === '' || phone.trim() === '') return;

    setLookup({ phase: 'searching' });
    try {
      const booking = await findBooking(code, phone);
      if (!booking) {
        setLookup({ phase: 'not_found' });
        return;
      }
      rememberBooking(booking.id);
      showToast('success', `พบการจอง ${booking.id} เพิ่มในรายการของคุณแล้ว`);
      setCode('');
      setPhone('');
      setHasSubmitted(false);
      setLookup({ phase: 'idle' });
    } catch (error) {
      setLookup({ phase: 'error', message: toApiError(error).message });
    }
  }

  return (
    <form className="lookup-form card" onSubmit={handleSubmit} noValidate aria-labelledby="lookup-title">
      <h2 className="card__title" id="lookup-title">
        ค้นหาด้วยรหัสการจอง
      </h2>
      <p className="lookup-form__lead">ใช้เมื่อจองจากอุปกรณ์อื่น หรือร้านจองให้ทาง LINE</p>
      <div className="lookup-form__fields">
        <Field id="lookup-code" label="รหัสการจอง" errors={codeErrors}>
          {(control) => (
            <input
              {...control}
              className="input code"
              type="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="SB-XXXX"
              maxLength={12}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          )}
        </Field>
        <Field id="lookup-phone" label="เบอร์โทรที่ใช้จอง" errors={phoneErrors}>
          {(control) => (
            <input
              {...control}
              className="input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          )}
        </Field>
        <Button type="submit" icon="search" loading={lookup.phase === 'searching'}>
          ค้นหา
        </Button>
      </div>
      <div aria-live="polite">
        {lookup.phase === 'not_found' && (
          <Alert tone="warning" title="ไม่พบการจองนี้">
            ตรวจรหัสการจองและเบอร์โทรอีกครั้ง ต้องตรงกับที่ใช้ตอนจองทั้งสองอย่าง
          </Alert>
        )}
        {lookup.phase === 'error' && (
          <Alert tone="error" title="ค้นหาไม่สำเร็จ">
            {lookup.message}
          </Alert>
        )}
      </div>
    </form>
  );
}

/** หน้าติดตามสถานะการจองของลูกค้า ไม่ต้องล็อกอิน: จำรายการที่จองจากอุปกรณ์นี้ และค้นหาด้วยรหัสกับเบอร์โทร */
export function MyBookingsPage() {
  const { bookings, mine, loadState, loadError, reload } = useBookingData();
  const rememberedIds = useRememberedBookingIds();
  const now = useNow();

  const myBookings = useMemo(() => {
    // ฐานข้อมูลรู้เองว่ารายการไหนเป็นของเบราว์เซอร์นี้ โหมดเก็บในเบราว์เซอร์ใช้รหัสที่จำไว้
    const found = (mine ?? rememberedIds)
      .map((id) => bookings.find((booking) => booking.id === id))
      .filter((booking): booking is Booking => booking !== undefined);
    return sortForCustomer(found, now);
  }, [mine, rememberedIds, bookings, now]);

  return (
    <div className="page page--narrow">
      <header className="page__head">
        <h1 className="page__title">การจองของฉัน</h1>
        <p className="page__lead">ติดตามสถานะคำขอ และยกเลิกการจองได้จากหน้านี้</p>
      </header>

      <section aria-labelledby="my-list-title" aria-busy={loadState === 'loading'}>
        <h2 className="section-title" id="my-list-title">
          รายการในอุปกรณ์นี้
          {loadState === 'ready' && myBookings.length > 0 && ` (${myBookings.length})`}
        </h2>

        {loadState === 'loading' && (
          <div className="card skeleton-card" role="status">
            <span className="visually-hidden">กำลังโหลดรายการจอง</span>
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--line skeleton--short" />
          </div>
        )}

        {loadState === 'error' && (
          <Alert
            tone="error"
            title="โหลดรายการจองไม่สำเร็จ"
            actions={
              <Button icon="refresh" onClick={() => void reload()}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {loadError}
          </Alert>
        )}

        {loadState === 'ready' && myBookings.length === 0 && (
          <EmptyState
            icon="calendar"
            title="ยังไม่มีการจองในอุปกรณ์นี้"
            description="เมื่อส่งคำขอจอง รายการจะมาอยู่ที่นี่พร้อมสถานะล่าสุด"
          >
            <a className="btn btn--primary" href="#book">
              จองห้องประชุม
            </a>
          </EmptyState>
        )}

        {loadState === 'ready' && myBookings.length > 0 && (
          <div className="my-bookings__list">
            {myBookings.map((booking) => (
              <BookingStatusCard key={booking.id} booking={booking} />
            ))}
          </div>
        )}
      </section>

      <LookupForm />
    </div>
  );
}
