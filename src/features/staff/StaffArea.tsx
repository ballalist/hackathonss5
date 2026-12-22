import { useEffect, useRef } from 'react';
import { useSignedInStaff } from '../../state/staffSession';
import { STAFF_LOGIN_TITLE_ID, StaffLoginPage } from './StaffLoginPage';
import { STAFF_TITLE_ID, StaffPage } from './StaffPage';

/**
 * ทางเข้าของหน้าพนักงาน: ยังไม่เข้าสู่ระบบเห็นฟอร์มเข้าสู่ระบบ เข้าแล้วจึงเห็นคิวงานและรายการจอง
 * การเข้าและออกจากระบบสลับเนื้อหาในที่อยู่เดิม จึงพาโฟกัสไปที่หัวข้อของเนื้อหาใหม่เอง
 * (ปุ่มที่เพิ่งกดหายไปพร้อมเนื้อหาเดิม ถ้าไม่ย้าย โฟกัสจะตกไปที่ต้นหน้า)
 */
export function StaffArea() {
  const acting = useSignedInStaff();
  const isSignedIn = acting !== null;
  const wasSignedIn = useRef(isSignedIn);

  useEffect(() => {
    if (wasSignedIn.current === isSignedIn) return;
    wasSignedIn.current = isSignedIn;
    window.scrollTo(0, 0);
    document.getElementById(isSignedIn ? STAFF_TITLE_ID : STAFF_LOGIN_TITLE_ID)?.focus({ preventScroll: true });
  }, [isSignedIn]);

  return acting ? <StaffPage acting={acting} /> : <StaffLoginPage />;
}
