import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { CustomerContact, ShopDateTime, TimeSelection } from '../domain/types';
import { type BusinessRules, businessRules, findOpenDate, listStartMinutes } from '../domain/businessRules';
import { addDays } from '../domain/time';
import { publishSnapshot } from '../platform/hostBridge';

export type BookingStep = 'search' | 'details' | 'result';

/** สิ่งที่ลูกค้ากำลังกรอกในขั้นตอนจอง เก็บไว้ระดับแอปเพื่อไม่ให้หายเมื่อสลับหน้า */
export interface BookingDraft {
  step: BookingStep;
  selection: TimeSelection;
  attendeeCount: number;
  roomId: string | null;
  customer: CustomerContact;
  note: string;
  acceptTerms: boolean;
  resultBookingId: string | null;
}

/** ค่าเริ่มต้น: รอบเวลาถัดไปที่ยังจองได้ของวันทำการแรก เพื่อให้เปิดหน้ามาแล้วเห็นห้องว่างทันที */
export function createInitialDraft(now: ShopDateTime, rules: BusinessRules): BookingDraft {
  let date = findOpenDate(now.date, rules);
  let startMinute = rules.openMinute;

  if (date === now.date) {
    const nextStart = listStartMinutes(rules).find(
      (minute) => minute > now.minute && minute + rules.minDurationMinutes <= rules.closeMinute,
    );
    if (nextStart === undefined) {
      date = findOpenDate(addDays(now.date, 1), rules);
    } else {
      startMinute = nextStart;
    }
  }

  return {
    step: 'search',
    selection: { date, startMinute, durationMinutes: rules.minDurationMinutes },
    attendeeCount: 2,
    roomId: null,
    customer: { name: '', phone: '', lineName: '' },
    note: '',
    acceptTerms: false,
    resultBookingId: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** กู้แบบร่างที่ host ส่งคืนมาหลังหน้าโหลดใหม่ ถ้ารูปร่างไม่ตรงให้ใช้ค่าเริ่มต้น */
export function restoreDraft(saved: unknown, fallback: BookingDraft): BookingDraft {
  if (!isRecord(saved) || !isRecord(saved.selection) || !isRecord(saved.customer)) return fallback;
  const { selection, customer } = saved;
  const step = saved.step;
  if (step !== 'search' && step !== 'details' && step !== 'result') return fallback;
  if (typeof selection.date !== 'string' || typeof saved.attendeeCount !== 'number') return fallback;

  return {
    step,
    selection: {
      date: selection.date,
      startMinute: typeof selection.startMinute === 'number' ? selection.startMinute : null,
      durationMinutes: typeof selection.durationMinutes === 'number' ? selection.durationMinutes : null,
    },
    attendeeCount: saved.attendeeCount,
    roomId: typeof saved.roomId === 'string' ? saved.roomId : null,
    customer: {
      name: typeof customer.name === 'string' ? customer.name : '',
      phone: typeof customer.phone === 'string' ? customer.phone : '',
      lineName: typeof customer.lineName === 'string' ? customer.lineName : '',
    },
    note: typeof saved.note === 'string' ? saved.note : '',
    acceptTerms: saved.acceptTerms === true,
    resultBookingId: typeof saved.resultBookingId === 'string' ? saved.resultBookingId : null,
  };
}

interface BookingDraftValue {
  draft: BookingDraft;
  updateDraft: (patch: Partial<BookingDraft>) => void;
  /** เริ่มจองรายการใหม่ โดยคงข้อมูลติดต่อเดิมไว้ให้ */
  startOver: (now: ShopDateTime) => void;
}

const BookingDraftContext = createContext<BookingDraftValue | null>(null);

export function BookingDraftProvider({
  initialDraft,
  children,
}: {
  initialDraft: BookingDraft;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState(initialDraft);

  const updateDraft = useCallback((patch: Partial<BookingDraft>) => {
    setDraft((previous) => ({ ...previous, ...patch }));
  }, []);

  const startOver = useCallback((now: ShopDateTime) => {
    setDraft((previous) => ({ ...createInitialDraft(now, businessRules), customer: previous.customer }));
  }, []);

  useEffect(() => {
    publishSnapshot(draft);
  }, [draft]);

  const value = useMemo(() => ({ draft, updateDraft, startOver }), [draft, updateDraft, startOver]);
  return <BookingDraftContext.Provider value={value}>{children}</BookingDraftContext.Provider>;
}

export function useBookingDraft(): BookingDraftValue {
  const value = useContext(BookingDraftContext);
  if (!value) throw new Error('useBookingDraft ต้องใช้ภายใน BookingDraftProvider');
  return value;
}
