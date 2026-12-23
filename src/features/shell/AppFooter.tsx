import { type DataSourceInfo, useDataSource } from '../../state/dataSource';
import { DemoTools } from './DemoTools';

/** บอกผู้ใช้ว่ารายการจองที่เห็นอยู่ที่ไหน และเป็นข้อมูลจริงหรือข้อมูลทดลอง */
function describeData({ mode, sandbox }: DataSourceInfo): string {
  if (mode === 'pending') return '';
  if (mode === 'local') return ' · รายการจองทั้งหมดเป็นข้อมูลตัวอย่าง และเก็บในเบราว์เซอร์นี้เท่านั้น';
  if (sandbox) return ' · โหมดทดลอง: ข้อมูลตัวอย่างชุดนี้แยกจากการจองจริงของร้าน และถูกลบเองภายใน 7 วัน';
  return ' · รายการจองอยู่ในฐานข้อมูลเดียวกันทุกอุปกรณ์ เว็บนี้ยังเป็นต้นแบบ โปรดใช้ชื่อและเบอร์โทรสมมติ';
}

export function AppFooter() {
  const source = useDataSource();
  return (
    <footer className="app-footer">
      <div className="app-footer__inner">
        <p className="app-footer__note">
          ต้นแบบระบบจองห้องประชุม SPACEBAR · Hackathon Season 4{describeData(source)}
        </p>
        <DemoTools />
      </div>
    </footer>
  );
}
