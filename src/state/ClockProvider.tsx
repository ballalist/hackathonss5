import { type ReactNode, createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ShopDateTime } from '../domain/types';
import { toShopDateTime } from '../domain/time';
import { demoControls, useDemoState } from './demoControls';

const ClockContext = createContext<ShopDateTime | null>(null);

const REFRESH_INTERVAL_MS = 15_000;

/**
 * ให้ "เวลาร้านตอนนี้" แก่ทั้งแอป ละเอียดระดับนาที
 * ตรวจเวลาจริงทุก 15 วินาทีเพื่อให้นาทีเปลี่ยนไม่ช้า หรือใช้เวลาจำลองเมื่อเปิดในเครื่องมือสาธิต
 */
export function ClockProvider({ children }: { children: ReactNode }) {
  const { simulatedNow } = useDemoState();
  const [realNowMs, setRealNowMs] = useState(demoControls.realNowMs);

  useEffect(() => {
    const refresh = () => setRealNowMs(demoControls.realNowMs());
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    // นาฬิกาของเครื่องถูกแก้ตามเวลาของ server หลังเปิดหน้า: อ่านเวลาใหม่ทันที
    const unsubscribe = demoControls.subscribe(refresh);
    return () => {
      window.clearInterval(timer);
      unsubscribe();
    };
  }, []);

  const real = toShopDateTime(realNowMs);
  const date = simulatedNow?.date ?? real.date;
  const minute = simulatedNow?.minute ?? real.minute;
  const now = useMemo<ShopDateTime>(() => ({ date, minute }), [date, minute]);

  return <ClockContext.Provider value={now}>{children}</ClockContext.Provider>;
}

export function useNow(): ShopDateTime {
  const now = useContext(ClockContext);
  if (!now) throw new Error('useNow ต้องใช้ภายใน ClockProvider');
  return now;
}
