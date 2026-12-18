import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Actor, Booking } from '../domain/types';
import type { BookingAction } from '../domain/bookingStatus';
import type { BookingRequestInput } from '../domain/bookingValidation';
import { type BookingApi, type CreateBookingOptions, toApiError } from '../services/bookingApi';
import { BOOKINGS_STORAGE_KEY } from '../services/bookingRepository';

export type LoadState = 'loading' | 'ready' | 'error';

interface BookingDataState {
  loadState: LoadState;
  loadError: string;
  bookings: Booking[];
}

export interface BookingDataValue extends BookingDataState {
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
 * แหล่งข้อมูลการจองชุดเดียวของแอป หน้าลูกค้าและหน้าพนักงานอ่านจากที่นี่
 * จึงเห็นสถานะห้องตรงกันเสมอ (R05) และรับการเปลี่ยนแปลงจากแท็บอื่นผ่าน storage event
 */
export function BookingDataProvider({ api, children }: { api: BookingApi; children: ReactNode }) {
  const [state, setState] = useState<BookingDataState>({ loadState: 'loading', loadError: '', bookings: [] });

  const reload = useCallback(async () => {
    setState((previous) => ({ ...previous, loadState: 'loading', loadError: '' }));
    try {
      const bookings = await api.listBookings();
      setState({ loadState: 'ready', loadError: '', bookings });
    } catch (error) {
      setState((previous) => ({ ...previous, loadState: 'error', loadError: toApiError(error).message }));
    }
  }, [api]);

  /** ดึงข้อมูลล่าสุดมาแสดงทันที ทั้งหลังบันทึกสำเร็จและหลังถูกปฏิเสธ (เช่น มีคนจองตัดหน้า) */
  const refreshFromStore = useCallback(() => {
    setState((previous) =>
      previous.loadState === 'ready' ? { ...previous, bookings: api.peekBookings() } : previous,
    );
  }, [api]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === BOOKINGS_STORAGE_KEY) refreshFromStore();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [refreshFromStore]);

  const value = useMemo<BookingDataValue>(
    () => ({
      ...state,
      reload,
      createBooking: async (input, actor, options) => {
        try {
          return await api.createBooking(input, actor, options);
        } finally {
          refreshFromStore();
        }
      },
      applyAction: async (bookingId, action, expectedRevision, actor) => {
        try {
          return await api.applyAction(bookingId, action, expectedRevision, actor);
        } finally {
          refreshFromStore();
        }
      },
      findBooking: (code, phone) => api.findByCodeAndPhone(code, phone),
      resetDemoData: async () => {
        const bookings = await api.resetDemoData();
        setState({ loadState: 'ready', loadError: '', bookings });
      },
    }),
    [state, reload, api, refreshFromStore],
  );

  return <BookingDataContext.Provider value={value}>{children}</BookingDataContext.Provider>;
}

export function useBookingData(): BookingDataValue {
  const value = useContext(BookingDataContext);
  if (!value) throw new Error('useBookingData ต้องใช้ภายใน BookingDataProvider');
  return value;
}
