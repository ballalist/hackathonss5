import { Fragment, type ReactNode } from 'react';

/**
 * คำทับศัพท์ที่พจนานุกรมตัดคำภาษาไทยของเบราว์เซอร์ไม่รู้จัก จึงถูกตัดขึ้นบรรทัดใหม่กลางคำ
 * (เช่น "เช็" ท้ายบรรทัด แล้ว "กอิน" ขึ้นบรรทัดใหม่)
 */
const UNBREAKABLE_TERMS = ['เช็กอิน'];
const TERM_PATTERN = new RegExp(`(${UNBREAKABLE_TERMS.join('|')})`);

/** ครอบคำใน UNBREAKABLE_TERMS ไม่ให้ถูกตัดกลางคำ ใช้กับประโยคยาวที่ขึ้นหลายบรรทัดบนจอแคบ */
export function keepTermsTogether(text: string): ReactNode {
  return text.split(TERM_PATTERN).map((part, index) =>
    UNBREAKABLE_TERMS.includes(part) ? (
      <span key={index} className="nowrap">
        {part}
      </span>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}
