import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { listBlockingBookings } from '../../domain/availability';
import { formatDateMedium, formatTimeRange } from '../../domain/time';
import type { MinuteOfDay } from '../../domain/types';
import { useBookingData } from '../../state/BookingDataProvider';
import { RoomCard } from './RoomCard';
import type { RoomSearch } from '../../state/useRoomSearch';

interface RoomResultsProps {
  search: RoomSearch;
  attendeeCount: number;
  onSelectRoom: (roomId: string) => void;
  onPickStart: (startMinute: MinuteOfDay) => void;
}

function TimelineLegend() {
  return (
    <ul className="legend" aria-label="ความหมายของแถบเวลา">
      <li>
        <span className="legend__swatch legend__swatch--busy" />
        ไม่ว่าง
      </li>
      <li>
        <span className="legend__swatch legend__swatch--buffer" />
        เวลาเตรียมห้อง
      </li>
      <li>
        <span className="legend__swatch legend__swatch--selected" />
        ช่วงที่คุณเลือก
      </li>
    </ul>
  );
}

function ResultsSkeleton() {
  return (
    <div className="room-list" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div key={index} className="card room-card skeleton-card">
          <div className="skeleton skeleton--title" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--bar" />
          <div className="skeleton skeleton--line skeleton--short" />
        </div>
      ))}
    </div>
  );
}

/** ผลค้นหาห้อง ครอบคลุมทุกสถานะ: กำลังโหลด โหลดไม่ได้ ข้อมูลค้นหายังผิด ไม่มีห้องว่าง และมีห้องว่าง */
export function RoomResults({ search, attendeeCount, onSelectRoom, onPickStart }: RoomResultsProps) {
  const { bookings } = useBookingData();
  const { phase, confirmedSelection: selection } = search;

  let heading = 'ห้องประชุม';
  if (phase === 'loading') heading = 'กำลังตรวจห้องว่าง';
  else if (phase === 'ready') heading = `ว่าง ${search.availableCount} จาก ${search.results.length} ห้อง`;
  else if (phase === 'invalid') heading = 'ยังค้นหาห้องไม่ได้';
  else if (phase === 'error') heading = 'โหลดข้อมูลห้องไม่สำเร็จ';

  return (
    <section className="results" aria-labelledby="results-heading" aria-busy={phase === 'loading'}>
      <div className="results__head">
        <div aria-live="polite">
          <h3 id="results-heading">{heading}</h3>
          {selection && (
            <p className="results__summary">
              {formatDateMedium(selection.date)} ·{' '}
              {formatTimeRange(selection.startMinute, selection.startMinute + selection.durationMinutes)} น. ·{' '}
              {attendeeCount} คน
            </p>
          )}
        </div>
        {phase === 'ready' && <TimelineLegend />}
      </div>

      {phase === 'loading' && <ResultsSkeleton />}

      {phase === 'error' && (
        <Alert
          tone="error"
          title="โหลดข้อมูลห้องไม่สำเร็จ"
          actions={
            <Button icon="refresh" onClick={search.retry}>
              ลองโหลดอีกครั้ง
            </Button>
          }
        >
          {search.loadError}
        </Alert>
      )}

      {phase === 'invalid' && (
        <Alert tone="warning" title="แก้ข้อมูลการค้นหาก่อน แล้วระบบจะแสดงห้องว่างให้ทันที">
          <ul className="plain-list">
            {search.inputIssues.map((issue) => (
              <li key={issue.code}>{issue.message}</li>
            ))}
          </ul>
        </Alert>
      )}

      {phase === 'ready' && selection && (
        <>
          {search.availableCount === 0 && (
            <Alert tone="info" title="ไม่มีห้องว่างในช่วงเวลานี้">
              ลองเวลาเริ่มอื่นที่แนะนำไว้ในแต่ละห้อง หรือเปลี่ยนวันที่
            </Alert>
          )}
          <div className="room-list">
            {search.results.map((result) => (
              <RoomCard
                key={result.room.id}
                result={result}
                selection={selection}
                blockingBookings={listBlockingBookings(result.room.id, selection.date, bookings)}
                onSelect={onSelectRoom}
                onPickStart={onPickStart}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
