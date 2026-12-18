import { type ReactNode, createContext, useCallback, useContext, useRef, useState } from 'react';
import { Icon } from '../components/Icon';

export type ToastTone = 'success' | 'error';

interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}

type ShowToast = (tone: ToastTone, message: string) => void;

const ToastContext = createContext<ShowToast | null>(null);

const SUCCESS_DURATION_MS = 5_000;
const ERROR_DURATION_MS = 9_000;

/**
 * แจ้งผลของการกระทำแบบสั้น ๆ มุมล่างของจอ
 * กล่องรวมเป็น live region ที่อยู่ในหน้าตลอด (role="status") ข้อความที่เพิ่มเข้ามาจึงถูกอ่านให้เสมอ
 * ข้อผิดพลาดใช้ role="alert" เพิ่มเพื่อให้อ่านทันที
 * ใช้เฉพาะเมื่อหน้าต่างปิดไปแล้วหรือไม่มีหน้าต่างเปิดอยู่ ผลที่เกิดในหน้าต่างที่ยังเปิดต้องแจ้งในหน้าต่างนั้น
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback<ShowToast>(
    (tone, message) => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((list) => [...list.slice(-2), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), tone === 'error' ? ERROR_DURATION_MS : SUCCESS_DURATION_MS);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="toast-viewport" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`toast toast--${toast.tone}`}
            role={toast.tone === 'error' ? 'alert' : undefined}
          >
            <Icon name={toast.tone === 'error' ? 'alert' : 'check'} />
            <span className="toast__message">{toast.message}</span>
            <button
              type="button"
              className="toast__close"
              aria-label="ปิดการแจ้งเตือน"
              onClick={() => dismiss(toast.id)}
            >
              <Icon name="x" size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  const showToast = useContext(ToastContext);
  if (!showToast) throw new Error('useToast ต้องใช้ภายใน ToastProvider');
  return showToast;
}
