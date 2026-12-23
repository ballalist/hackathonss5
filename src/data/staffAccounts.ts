/**
 * บัญชีสาธิตของหน้าพนักงาน หนึ่งบัญชีต่อผู้ทำรายการหนึ่งคน (ดู staff.ts)
 *
 * ค่าเหล่านี้เปิดเผยใน README เพื่อให้ผู้ตรวจต้นแบบเข้าหน้าพนักงานได้ ไม่ใช่ความลับ และอยู่ในไฟล์ที่ส่งให้ผู้เปิดเว็บทุกคน
 * เว็บที่ต่อฐานข้อมูลให้ firestore.rules ตรวจรหัสผ่านกับค่า hash ที่คำนวณจากบัญชีชุดนี้ (แก้ที่นี่แล้วต้องแก้ที่กติกาด้วย
 * ชุดทดสอบ rulesFile.test.ts จะบอก) ส่วนเว็บที่เก็บข้อมูลในเบราว์เซอร์เทียบกับรายการนี้โดยตรง
 * ก่อนรับข้อมูลลูกค้าจริงต้องเลิกใช้บัญชีชุดนี้และสร้างบัญชีรายคน (docs/database.md)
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
