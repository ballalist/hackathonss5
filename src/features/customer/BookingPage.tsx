import { useEffect, useRef } from 'react';
import { StepIndicator } from '../../components/StepIndicator';
import { businessRules } from '../../domain/businessRules';
import type { MinuteOfDay, TimeSelection } from '../../domain/types';
import { type BookingStep, useBookingDraft } from '../../state/BookingDraftProvider';
import { useNow } from '../../state/ClockProvider';
import { listKeyFacts } from './customerCopy';
import { DetailsStep } from './DetailsStep';
import { ResultStep } from './ResultStep';
import { RoomResults } from './RoomResults';
import { SearchPanel } from './SearchPanel';
import { useRoomSearch } from '../../state/useRoomSearch';

const STEP_LABELS = ['เลือกเวลาและห้อง', 'ข้อมูลผู้จอง', 'ผลการจอง'];
const STEP_INDEX: Record<BookingStep, number> = { search: 0, details: 1, result: 2 };

/** หน้าจองของลูกค้า: ค้นหาห้องว่าง → กรอกข้อมูลและส่งคำขอ → เห็นสถานะของคำขอ */
export function BookingPage() {
  const { draft, updateDraft } = useBookingDraft();
  const now = useNow();
  const search = useRoomSearch(draft.selection, draft.attendeeCount);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(draft.step);

  // เมื่อเปลี่ยนขั้น ย้ายโฟกัสไปที่หัวข้อของขั้นใหม่ เพื่อให้ผู้ใช้คีย์บอร์ดและโปรแกรมอ่านหน้าจอรู้ว่าหน้าเปลี่ยน
  useEffect(() => {
    if (shownStep.current === draft.step) return;
    shownStep.current = draft.step;
    window.scrollTo(0, 0);
    stepHeadingRef.current?.focus({ preventScroll: true });
  }, [draft.step]);

  const changeSelection = (patch: Partial<TimeSelection>) =>
    updateDraft({ selection: { ...draft.selection, ...patch } });
  const pickStart = (startMinute: MinuteOfDay) => changeSelection({ startMinute });
  const selectRoom = (roomId: string) => updateDraft({ roomId, step: 'details' });

  return (
    <div className="page">
      <header className="page__head">
        <h1 className="page__title">จองห้องประชุม</h1>
        {/* คำแนะนำและเงื่อนไขย่อแสดงเฉพาะขั้นแรก ขั้นถัดไปให้พื้นที่กับฟอร์มและผลการจอง */}
        {draft.step === 'search' && (
          <>
            <p className="page__lead">เลือกวัน เวลา และจำนวนคน ระบบแสดงห้องที่ว่างให้ทันที ส่งคำขอแล้วรอร้านยืนยัน</p>
            <ul className="fact-list" aria-label="เงื่อนไขสำคัญ">
              {listKeyFacts(businessRules).map((fact) => (
                <li key={fact} className="fact">
                  {fact}
                </li>
              ))}
            </ul>
          </>
        )}
      </header>

      <StepIndicator steps={STEP_LABELS} current={STEP_INDEX[draft.step]} label="ขั้นตอนการจอง" />

      {draft.step === 'search' && (
        <section className="step" aria-labelledby="search-step-title">
          <h2 ref={stepHeadingRef} tabIndex={-1} className="step-title" id="search-step-title">
            เลือกวันและเวลา แล้วเลือกห้องที่ว่าง
          </h2>
          <div className="booking-layout">
            <SearchPanel
              selection={draft.selection}
              attendeeCount={draft.attendeeCount}
              issues={search.inputIssues}
              now={now}
              onSelectionChange={changeSelection}
              onAttendeeCountChange={(attendeeCount) => updateDraft({ attendeeCount })}
            />
            <RoomResults
              search={search}
              attendeeCount={draft.attendeeCount}
              onSelectRoom={selectRoom}
              onPickStart={pickStart}
            />
          </div>
        </section>
      )}

      {draft.step === 'details' && <DetailsStep headingRef={stepHeadingRef} />}
      {draft.step === 'result' && <ResultStep headingRef={stepHeadingRef} />}
    </div>
  );
}
