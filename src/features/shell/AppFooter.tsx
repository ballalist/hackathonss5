import { DemoTools } from './DemoTools';

export function AppFooter() {
  return (
    <footer className="app-footer">
      <div className="app-footer__inner">
        <p className="app-footer__note">
          ต้นแบบระบบจองห้องประชุม SPACEBAR · Hackathon Season 4 · รายการจองทั้งหมดเป็นข้อมูลตัวอย่าง
          และเก็บในเบราว์เซอร์นี้เท่านั้น
        </p>
        <DemoTools />
      </div>
    </footer>
  );
}
