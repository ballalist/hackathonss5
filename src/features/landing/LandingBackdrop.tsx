/**
 * พื้นหลังของช่วงกลางหน้าแรก: พื้นสีกรมท่าเข้ม ดวงแสงสามสี และลายจุด อยู่นิ่งกับจอขณะที่เนื้อหาเลื่อนผ่าน
 * การ์ดของแต่ละส่วนเป็นแผ่นกระจกฝ้า (.landing-frost) ที่มองทะลุเห็นพื้นหลังนี้แบบเบลอ
 *
 * เป็นของตกแต่งล้วน จึงซ่อนจากโปรแกรมอ่านหน้าจอ สีและความทึบของแต่ละชั้นมาจาก src/design/tokens.ts (aurora)
 * ซึ่งคำนวณสีที่สว่างที่สุดที่พื้นหลังนี้แสดงได้ไว้ตรวจความต่างสีของข้อความ ถ้าเพิ่มชั้นใหม่ที่นี่ ต้องเพิ่มใน tokens.ts ด้วย
 */
export function LandingBackdrop() {
  return (
    <div className="landing-backdrop" aria-hidden="true">
      <div className="landing-backdrop__view">
        <span className="landing-backdrop__glow" />
        <span className="landing-backdrop__glow" />
        <span className="landing-backdrop__glow" />
        <span className="landing-backdrop__grid" />
      </div>
    </div>
  );
}
