import { type ReactNode, useEffect, useId, useRef } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: 'md' | 'lg';
  /** กำลังบันทึก: ปิดหน้าต่างไม่ได้จนกว่าจะรู้ผล ผลสำเร็จหรือข้อผิดพลาดจึงไม่หายไปพร้อมหน้าต่าง */
  busy?: boolean;
}

/**
 * ปุ่มที่เปิดหน้าต่างซึ่งเพิ่งปิดไป ส่งต่อให้หน้าต่างที่เปิดต่อกันทันที (เช่น รายละเอียด → เช็กอิน)
 * เพราะตอนหน้าต่างถัดไปเปิด โฟกัสตกไปอยู่ที่ body แล้ว
 */
let handedOverOpener: HTMLElement | null = null;

const FALLBACK_SELECTOR = '[data-focus-fallback]';

/**
 * จุดที่ควรได้โฟกัสคืนเมื่อปุ่มเดิมหายไป (เช่น ปุ่ม "ยืนยัน" หายหลังสถานะเปลี่ยน)
 * ลำดับ: ปุ่มสำรองในกลุ่มเดิม (data-focus-group) → กลุ่มอื่นที่ใช้ชื่อเดียวกัน → เนื้อหาหลัก
 * ผู้ใช้คีย์บอร์ดจึงอยู่ที่แถวเดิม ไม่ถูกส่งกลับไปต้นหน้า
 */
function findFocusFallback(group: HTMLElement | null): HTMLElement | null {
  const sameGroup = group?.isConnected ? group.querySelector<HTMLElement>(FALLBACK_SELECTOR) : null;
  if (sameGroup) return sameGroup;
  const key = group?.dataset.focusGroup;
  const sameKey = key
    ? document.querySelector<HTMLElement>(`[data-focus-group="${CSS.escape(key)}"] ${FALLBACK_SELECTOR}`)
    : null;
  return sameKey ?? document.getElementById('main');
}

/**
 * หน้าต่างโต้ตอบบน <dialog> ของเบราว์เซอร์ ซึ่งกักโฟกัสและปิดด้วยปุ่ม Esc ให้เอง
 * แสดงเมื่อ component ถูก mount และปิดเมื่อผู้เรียกเลิก render
 */
export function Modal({ title, onClose, children, size = 'md', busy = false }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const openerGroupRef = useRef<HTMLElement | null>(null);
  /** คลิกพื้นหลังนับเมื่อทั้งกดและปล่อยเมาส์นอกกล่อง การลากเลือกข้อความแล้วปล่อยนอกกล่องจึงไม่ปิดหน้าต่าง */
  const pressStartedOnBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      const active = document.activeElement;
      const opener = active instanceof HTMLElement && active !== document.body ? active : handedOverOpener;
      handedOverOpener = null;
      openerRef.current = opener;
      openerGroupRef.current = opener?.closest<HTMLElement>('[data-focus-group]') ?? null;
      dialog.showModal();
    }

    return () => {
      const opener = openerRef.current;
      const group = openerGroupRef.current;
      handedOverOpener = opener;
      // คืนโฟกัสหลัง dialog ถูกถอดออกจากหน้าแล้วจริง ๆ
      queueMicrotask(() => {
        handedOverOpener = null;
        // ยังอยู่ (StrictMode เรียกซ้ำ) หรือมีหน้าต่างอื่นเปิดต่อ: หน้าต่างนั้นรับช่วงไปแล้ว
        if (dialog.isConnected || document.querySelector('dialog[open]')) return;
        // คืนโฟกัสเฉพาะเมื่อโฟกัสหลุดไปที่ body ถ้าหน้าที่มาแทนวางโฟกัสไว้แล้ว ไม่ดึงกลับ
        // (เช่น ออกจากระบบในจังหวะที่หน้าต่างเพิ่งปิด: โฟกัสต้องอยู่ที่หัวข้อของฟอร์มเข้าสู่ระบบ ไม่ใช่เนื้อหาหลัก)
        const active = document.activeElement;
        if (active && active !== document.body) return;
        const target = opener?.isConnected ? opener : findFocusFallback(group);
        target?.focus({ preventScroll: true });
      });
    };
  }, []);

  const requestClose = () => {
    if (!busy) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className={cx('modal', `modal--${size}`)}
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
      onClose={onClose}
      onCancel={(event) => {
        // ปุ่ม Esc ระหว่างกำลังบันทึก: ยังไม่ปิด
        if (busy) event.preventDefault();
      }}
      onPointerDown={(event) => {
        pressStartedOnBackdrop.current = event.target === dialogRef.current;
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && pressStartedOnBackdrop.current) requestClose();
      }}
    >
      <div className="modal__panel">
        <header className="modal__header">
          <h2 className="modal__title" id={titleId}>
            {title}
          </h2>
          <button type="button" className="icon-button" aria-label="ปิดหน้าต่าง" disabled={busy} onClick={requestClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="modal__content">{children}</div>
      </div>
    </dialog>
  );
}
