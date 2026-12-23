import { type ReactNode, createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import type { Actor, Booking } from '../domain/types';
import type { BookingAction } from '../domain/bookingStatus';
import type { BookingRequestInput } from '../domain/bookingValidation';
import type { CreateBookingOptions } from '../services/bookingApi';
import type { BookingGateway, BookingView } from '../services/bookingGateway';

export type { LoadState } from '../services/bookingGateway';

export interface BookingDataValue extends BookingView {
  reload: () => Promise<void>;
  createBooking: (input: BookingRequestInput, actor: Actor, options?: CreateBookingOptions) => Promise<Booking>;
  applyAction: (
    bookingId: string,
    action: BookingAction,
    expectedRevision: number,
    actor: Actor,
  ) => Promise<Booking>;
  findBooking: (code: string, phone: string) => Promise<Booking | null>;
  resetDemoData: () => Promise<void>;
}

const BookingDataContext = createContext<BookingDataValue | null>(null);

/**
 * แหล่งข้อมูลการจองชุดเดียวของแอป หน้าลูกค้าและหน้าพนักงานอ่านจากที่นี่ จึงเห็นสถานะห้องตรงกันเสมอ (R05)
 * ข้อมูลมาจาก gateway ซึ่งแจ้งเองเมื่อมีการเปลี่ยนแปลง ทั้งจากหน้านี้ จากแท็บอื่น และจากอุปกรณ์อื่นเมื่อต่อฐานข้อมูล
 */
export function BookingDataProvider({ gateway, children }: { gateway: BookingGateway; children: ReactNode }) {
  const view = useSyncExternalStore(gateway.subscribe, gateway.getView);

  const value = useMemo<BookingDataValue>(
    () => ({
      ...view,
      reload: () => gateway.reload(),
      createBooking: (input, actor, options) => gateway.createBooking(input, actor, options),
      applyAction: (bookingId, action, expectedRevision, actor) =>
        gateway.applyAction(bookingId, action, expectedRevision, actor),
      findBooking: (code, phone) => gateway.findByCodeAndPhone(code, phone),
      resetDemoData: () => gateway.resetDemoData(),
    }),
    [view, gateway],
  );

  return <BookingDataContext.Provider value={value}>{children}</BookingDataContext.Provider>;
}

export function useBookingData(): BookingDataValue {
  const value = useContext(BookingDataContext);
  if (!value) throw new Error('useBookingData ต้องใช้ภายใน BookingDataProvider');
  return value;
}
