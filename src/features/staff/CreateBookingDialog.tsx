import { type FormEvent, useMemo, useState } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Field, FieldErrors } from '../../components/Field';
import { Keycap } from '../../components/Keycap';
import { Modal } from '../../components/Modal';
import { SaveFailureAlert } from '../../components/SaveFailureAlert';
import { useFeedbackFocus } from '../../components/useFeedbackFocus';
import { rooms } from '../../data/rooms';
import {
  businessRules,
  isOpenOn,
  latestBookableDate,
  listDurations,
  listStartMinutes,
} from '../../domain/businessRules';
import { CHANNEL_LABELS } from '../../domain/bookingFactory';
import {
  type BookingRequestInput,
  type FieldKey,
  type RuleIssue,
  issuesForField,
  validateBookingRequest,
} from '../../domain/bookingValidation';
import { formatBaht } from '../../domain/pricing';
import { formatDuration, formatTime } from '../../domain/time';
import type { Actor, Booking, BookingChannel, CustomerContact, IsoDate, TimeSelection } from '../../domain/types';
import { type ApiError, toApiError } from '../../services/apiError';
import { useBookingData } from '../../state/BookingDataProvider';
import { createInitialDraft } from '../../state/BookingDraftProvider';
import { useNow } from '../../state/ClockProvider';
import { useToast } from '../../state/ToastProvider';
import { useLateConfirmation } from '../../state/useLateConfirmation';
import { useRoomSearch } from '../../state/useRoomSearch';

const STAFF_CHANNELS: BookingChannel[] = ['line', 'walk_in'];

/** ช่องเวลาที่มีผลต่อรายการห้อง แสดงข้อผิดพลาดทันทีโดยไม่ต้องรอกดบันทึก */
const LIVE_FIELDS: FieldKey[] = ['date', 'startTime', 'duration', 'attendeeCount'];

interface CreateBookingDialogProps {
  /** วันที่พนักงานกำลังดูอยู่ ใช้เป็นค่าเริ่มต้นถ้ายังจองได้ */
  initialDate: IsoDate;
  actor: Actor;
  onClose: () => void;
  onCreated: (booking: Booking) => void;
}

/**
 * พนักงานบันทึกการจองแทนลูกค้าที่ทักมาทาง LINE หรือมาที่หน้าร้าน (R01, R02)
 * ใช้กติกาและการตรวจห้องว่างชุดเดียวกับหน้าลูกค้า จึงจองซ้อนกับคำขอจากเว็บไม่ได้
 */
export function CreateBookingDialog({ initialDate, actor, onClose, onCreated }: CreateBookingDialogProps) {
  const { bookings, createBooking } = useBookingData();
  const now = useNow();
  const showToast = useToast();
  const rules = businessRules;
  const lastDate = latestBookableDate(now.date, rules);

  const [selection, setSelection] = useState<TimeSelection>(() => {
    const fallback = createInitialDraft(now, rules).selection;
    const canUseInitialDate = initialDate > now.date && initialDate <= lastDate && isOpenOn(initialDate, rules);
    return canUseInitialDate ? { ...fallback, date: initialDate, startMinute: rules.openMinute } : fallback;
  });
  const [attendeeCount, setAttendeeCount] = useState(2);
  const [roomId, setRoomId] = useState('');
  const [channel, setChannel] = useState<BookingChannel>('line');
  const [customer, setCustomer] = useState<CustomerContact>({ name: '', phone: '', lineName: '' });
  const [note, setNote] = useState('');
  const [confirmNow, setConfirmNow] = useState(true);
  const [depositReceived, setDepositReceived] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const { feedbackRef, focusFeedback } = useFeedbackFocus();

  const search = useRoomSearch(selection, attendeeCount);
  const selectedResult = search.results.find((result) => result.room.id === roomId);
  // ห้องที่เลือกไว้นับว่าเลือกอยู่ต่อเมื่อยังว่างตามวัน เวลา และจำนวนคนล่าสุด
  // เปลี่ยนเวลาแล้วห้องไม่ว่าง = ยังไม่ได้เลือกห้อง ยอดรวมและมัดจำของห้องเดิมจึงไม่ค้างอยู่บนจอ
  const selectedRoomId = selectedResult?.availability.status === 'available' ? roomId : '';
  // ระหว่างบันทึก ช่วงเวลาที่เพิ่งกันให้รายการนี้อาจมาถึงหน้าจอก่อนคำตอบ จึงยังไม่ถือว่าห้องไม่ว่างแล้ว
  const selectionLapsed = search.phase === 'ready' && roomId !== '' && selectedRoomId === '' && !isSaving;

  const input = useMemo<BookingRequestInput>(
    () => ({ roomId: selectedRoomId, selection, attendeeCount, customer, note, channel }),
    [selectedRoomId, selection, attendeeCount, customer, note, channel],
  );
  const issues = useMemo(
    () => validateBookingRequest(input, { rooms, bookings, rules, now }),
    [input, bookings, rules, now],
  );

  const errorsFor = (field: FieldKey): string[] => {
    const isVisible = hasSubmitted || LIVE_FIELDS.includes(field);
    return isVisible ? issuesForField(issues, field).map((item: RuleIssue) => item.message) : [];
  };
  const roomErrors =
    selectionLapsed && selectedResult
      ? [`ห้อง ${selectedResult.room.name} ไม่ว่างในช่วงเวลานี้แล้ว เลือกห้องอื่นหรือเปลี่ยนเวลา`]
      : errorsFor('room');
  const quote = selectedRoomId ? selectedResult?.quote : undefined;
  const patchSelection = (patch: Partial<TimeSelection>) => setSelection((previous) => ({ ...previous, ...patch }));
  const patchCustomer = (patch: Partial<CustomerContact>) => setCustomer((previous) => ({ ...previous, ...patch }));

  const finish = (booking: Booking) => {
    showToast('success', `บันทึกการจอง ${booking.id} แล้ว`);
    onCreated(booking);
  };
  useLateConfirmation(failure, finish);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setHasSubmitted(true);
    setFailure(null);
    if (issues.length > 0) {
      focusFeedback();
      return;
    }

    setIsSaving(true);
    try {
      const booking = await createBooking(input, actor, {
        confirmImmediately: confirmNow,
        depositReceived: confirmNow && depositReceived,
      });
      finish(booking);
    } catch (error) {
      setFailure(toApiError(error));
      setIsSaving(false);
      focusFeedback();
    }
  }

  return (
    <Modal title="บันทึกการจองใหม่" size="lg" busy={isSaving} onClose={onClose}>
      <form className="dialog-form" onSubmit={handleSubmit} noValidate>
        <div ref={feedbackRef} tabIndex={-1} className="feedback-slot">
          <SaveFailureAlert error={failure} title="บันทึกไม่สำเร็จ" />
          {hasSubmitted && !failure && issues.length > 0 && (
            <Alert tone="error" title={`แก้ไข ${issues.length} จุดก่อนบันทึก`}>
              <ul className="plain-list">
                {issues.map((item) => (
                  <li key={item.code}>{item.message}</li>
                ))}
              </ul>
            </Alert>
          )}
        </div>

        <fieldset className="fieldset">
          <legend className="field__label">ลูกค้าติดต่อมาทาง</legend>
          <div className="chip-row">
            {STAFF_CHANNELS.map((option) => (
              <label key={option} className="choice-chip">
                <input
                  type="radio"
                  name="create-channel"
                  className="visually-hidden"
                  checked={channel === option}
                  onChange={() => setChannel(option)}
                />
                <span className="choice-chip__face">{CHANNEL_LABELS[option]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="form-grid">
          <Field id="create-date" label="วันที่" errors={errorsFor('date')}>
            {(control) => (
              <input
                {...control}
                className="input"
                type="date"
                min={now.date}
                max={lastDate}
                value={selection.date}
                onChange={(event) => patchSelection({ date: event.target.value })}
              />
            )}
          </Field>
          <Field id="create-start" label="เวลาเริ่ม" errors={errorsFor('startTime')}>
            {(control) => (
              <select
                {...control}
                className="input"
                value={selection.startMinute ?? ''}
                onChange={(event) =>
                  patchSelection({ startMinute: event.target.value === '' ? null : Number(event.target.value) })
                }
              >
                {selection.startMinute === null && <option value="">เลือกเวลา</option>}
                {listStartMinutes(rules).map((minute) => (
                  <option key={minute} value={minute}>
                    {formatTime(minute)} น.
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="create-duration" label="ระยะเวลา" errors={errorsFor('duration')}>
            {(control) => (
              <select
                {...control}
                className="input"
                value={selection.durationMinutes ?? ''}
                onChange={(event) =>
                  patchSelection({ durationMinutes: event.target.value === '' ? null : Number(event.target.value) })
                }
              >
                {selection.durationMinutes === null && <option value="">เลือกระยะเวลา</option>}
                {listDurations(rules).map((duration) => (
                  <option key={duration} value={duration}>
                    {formatDuration(duration)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="create-attendees" label="จำนวนคน" errors={errorsFor('attendeeCount')}>
            {(control) => (
              <input
                {...control}
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                value={Number.isFinite(attendeeCount) ? attendeeCount : ''}
                onChange={(event) =>
                  setAttendeeCount(event.target.value === '' ? Number.NaN : Number(event.target.value))
                }
              />
            )}
          </Field>
        </div>

        <fieldset className="fieldset" aria-describedby="create-room-error" aria-busy={search.phase === 'loading'}>
          <legend className="field__label">ห้อง</legend>
          {search.phase === 'invalid' && <p className="field__hint">แก้วัน เวลา หรือจำนวนคนก่อน แล้วจึงเลือกห้อง</p>}
          {search.phase === 'loading' && <p className="field__hint">กำลังตรวจห้องว่าง</p>}
          {search.phase === 'error' && (
            <Alert
              tone="error"
              title="โหลดรายการจองไม่สำเร็จ จึงยังตรวจห้องว่างไม่ได้"
              actions={
                <Button size="sm" icon="refresh" onClick={search.retry}>
                  ลองโหลดอีกครั้ง
                </Button>
              }
            >
              {search.loadError}
            </Alert>
          )}
          {search.phase === 'ready' && (
            <div className="room-options">
              {search.results.map(({ room, availability }) => {
                const isAvailable = availability.status === 'available';
                return (
                  <label key={room.id} className="room-option">
                    <input
                      type="radio"
                      name="create-room"
                      className="visually-hidden"
                      checked={selectedRoomId === room.id}
                      disabled={!isAvailable}
                      onChange={() => setRoomId(room.id)}
                    />
                    <span className="room-option__face">
                      <Keycap label={room.name} small />
                      <span className="room-option__text">
                        <span className="cell-main">
                          {room.capacity} คน · {formatBaht(room.pricePerHour)}/ชม.
                        </span>
                        <span className="cell-sub">{isAvailable ? 'ว่าง' : availability.reason.message}</span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <FieldErrors id="create-room-error" errors={roomErrors} />
        </fieldset>

        <div className="form-grid">
          <Field id="create-name" label="ชื่อลูกค้า" errors={errorsFor('customerName')}>
            {(control) => (
              <input
                {...control}
                className="input"
                type="text"
                autoComplete="off"
                maxLength={80}
                value={customer.name}
                onChange={(event) => patchCustomer({ name: event.target.value })}
              />
            )}
          </Field>
          <Field id="create-phone" label="เบอร์โทร" errors={errorsFor('customerPhone')}>
            {(control) => (
              <input
                {...control}
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                maxLength={20}
                value={customer.phone}
                onChange={(event) => patchCustomer({ phone: event.target.value })}
              />
            )}
          </Field>
          <Field id="create-line" label="ชื่อ LINE" optional>
            {(control) => (
              <input
                {...control}
                className="input"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={60}
                value={customer.lineName}
                onChange={(event) => patchCustomer({ lineName: event.target.value })}
              />
            )}
          </Field>
          <Field id="create-note" label="หมายเหตุ" optional>
            {(control) => (
              <input
                {...control}
                className="input"
                type="text"
                maxLength={200}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </Field>
        </div>

        <div className="confirm-options">
          <label className="checkbox-row" htmlFor="create-confirm">
            <input
              id="create-confirm"
              type="checkbox"
              checked={confirmNow}
              onChange={(event) => setConfirmNow(event.target.checked)}
            />
            <span>
              ยืนยันการจองทันที
              <span className="checkbox-row__hint">ถ้าไม่ติ๊ก รายการจะอยู่ในสถานะรอยืนยันและยังกันห้องไว้</span>
            </span>
          </label>
          {confirmNow && quote && quote.deposit > 0 && (
            <label className="checkbox-row" htmlFor="create-deposit">
              <input
                id="create-deposit"
                type="checkbox"
                checked={depositReceived}
                onChange={(event) => setDepositReceived(event.target.checked)}
              />
              <span>ได้รับมัดจำ {formatBaht(quote.deposit)} แล้ว</span>
            </label>
          )}
        </div>

        <div className="dialog-actions">
          {quote && (
            <p className="dialog-actions__total">
              รวม <strong>{formatBaht(quote.total)}</strong>
              {quote.deposit > 0 && ` · มัดจำ ${formatBaht(quote.deposit)}`}
            </p>
          )}
          <Button disabled={isSaving} onClick={onClose}>
            ปิด
          </Button>
          <Button type="submit" variant="primary" loading={isSaving}>
            บันทึกการจอง
          </Button>
        </div>
      </form>
    </Modal>
  );
}
