/**
 * บัญชีสาธิตของหน้าพนักงาน หนึ่งบัญชีต่อผู้ทำรายการหนึ่งคน (ดู staff.ts)
 *
 * ค่าเหล่านี้เป็นข้อมูลตัวอย่างที่เปิดเผยใน README เพื่อให้ผู้ตรวจต้นแบบเข้าหน้าพนักงานได้ ไม่ใช่ความลับ
 * ต้นแบบไม่มี server รหัสผ่านจึงถูกตรวจในเบราว์เซอร์ และอยู่ในไฟล์ที่ส่งให้ผู้เปิดเว็บทุกคน
 * ระบบจริงต้องตรวจรหัสผ่านที่ server เก็บเฉพาะค่า hash และห้ามนำรหัสผ่านชุดนี้ไปใช้
 */
export interface StaffAccount {
  /** ตัวพิมพ์เล็กไม่มีช่องว่าง: ระบบแปลงสิ่งที่ผู้ใช้พิมพ์เป็นรูปแบบนี้ก่อนเทียบ */
  username: string;
  password: string;
  staffId: string;
}

export const demoStaffAccounts: StaffAccount[] = [
  { username: 'morning', password: 'demo-morning', staffId: 'staff-morning' },
  { username: 'afternoon', password: 'demo-afternoon', staffId: 'staff-afternoon' },
  { username: 'owner', password: 'demo-owner', staffId: 'owner-nan' },
];
