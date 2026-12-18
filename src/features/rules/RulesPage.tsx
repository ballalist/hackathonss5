import { rooms } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import { confirmedRequirements, listAssumptions } from '../../domain/requirements';

/**
 * หน้าที่มาของกติกา: แยกสิ่งที่พี่แนนยืนยันในการสัมภาษณ์ Season 1 ออกจากค่าที่ต้นแบบสมมติขึ้น
 * ค่าสมมติอ่านจากไฟล์ตั้งค่าโดยตรง หน้านี้จึงตรงกับสิ่งที่ระบบใช้ตรวจจริงเสมอ
 */
export function RulesPage() {
  const assumptions = listAssumptions(businessRules, rooms);

  return (
    <div className="page page--narrow">
      <header className="page__head">
        <h1 className="page__title">กติกาและที่มา</h1>
        <p className="page__lead">
          ต้นแบบนี้สร้างจากสิ่งที่พี่แนนเล่าใน Hackathon Season 1 เรื่องที่พี่แนนยังไม่ได้ตอบถูกตั้งเป็นสมมติฐานและแยกไว้ด้านล่าง
        </p>
      </header>

      <section className="rules-section" aria-labelledby="confirmed-title">
        <h2 className="section-title" id="confirmed-title">
          พี่แนนยืนยันแล้ว
          <span className="count-pill">{confirmedRequirements.length}</span>
        </h2>
        <ol className="rule-list">
          {confirmedRequirements.map((requirement) => (
            <li key={requirement.id} className="rule-item card">
              <span className="rule-item__id code">{requirement.id}</span>
              <div className="rule-item__body">
                <p className="rule-item__statement">{requirement.statement}</p>
                <p className="rule-item__usage">
                  <span className="rule-item__label">ใช้ในต้นแบบ</span>
                  {requirement.usedIn}
                </p>
              </div>
              <span className="flag flag--ok rule-item__tag">ยืนยันแล้ว</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="rules-section" aria-labelledby="assumed-title">
        <h2 className="section-title" id="assumed-title">
          สมมติฐานที่รอพี่แนนยืนยัน
          <span className="count-pill">{assumptions.length}</span>
        </h2>
        <p className="rules-section__lead">
          ค่าทั้งหมดอยู่ในไฟล์ตั้งค่า <span className="code">src/domain/businessRules.ts</span> และ{' '}
          <span className="code">src/data/rooms.ts</span> เมื่อได้คำตอบจริง แก้ที่เดียวแล้วทั้งหน้าจอและการตรวจเปลี่ยนตาม
        </p>
        <ol className="rule-list">
          {assumptions.map((assumption) => (
            <li key={assumption.id} className="rule-item card">
              <span className="rule-item__id code">{assumption.id}</span>
              <div className="rule-item__body">
                <p className="rule-item__statement">{assumption.topic}</p>
                <p className="rule-item__usage">{assumption.value}</p>
              </div>
              <span className="flag flag--warn rule-item__tag">สมมติฐาน</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
