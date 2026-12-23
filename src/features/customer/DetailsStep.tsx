import { type FormEvent, type RefObject, useMemo, useState } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Field, FieldErrors } from '../../components/Field';
import { useFeedbackFocus } from '../../components/useFeedbackFocus';
import { findRoom, rooms } from '../../data/rooms';
import { businessRules } from '../../domain/businessRules';
import {
  type BookingRequestInput,
  type FieldKey,
  type RuleIssue,
  issuesForField,
  toConfirmedSelection,
  validateBookingRequest,
  validateTermsAccepted,
} from '../../domain/bookingValidation';
import { quotePrice } from '../../domain/pricing';
import type { Booking, CustomerContact } from '../../domain/types';
import { type ApiError, toApiError } from '../../services/apiError';
import { useBookingData } from '../../state/BookingDataProvider';
import { useDataSource } from '../../state/dataSource';
import { useBookingDraft } from '../../state/BookingDraftProvider';
import { useNow } from '../../state/ClockProvider';
import { rememberBooking } from '../../state/rememberedBookings';
import { useToast } from '../../state/ToastProvider';
import { useLateConfirmation } from '../../state/useLateConfirmation';
import { listBookingConditions } from './customerCopy';
import { SelectionSummary } from './SelectionSummary';

/** ช่องที่ลูกค้าแก้ได้ในขั้นนี้ ปัญหาของช่องอื่น (วัน เวลา ห้อง) ต้องกลับไปแก้ที่ขั้นแรก */
const FORM_FIELD_IDS: Partial<Record<FieldKey, string>> = {
  customerName: 'booking-name',
  customerPhone: 'booking-phone',
  acceptTerms: 'booking-terms',
};

const FAILURE_TITLES: Record<ApiError['kind'], string> = {
  conflict: 'ห้องนี้เพิ่งถูกจองไปแล้ว',
  network: 'ส่งคำขอไม่สำเร็จ ข้อมูลที่กรอกยังอยู่ครบ',
  unconfirmed: 'ยังไม่รู้ว่าคำขอถึงร้านหรือไม่',
  validation: 'ส่งคำขอไม่สำเร็จ',
  stale: 'ส่งคำขอไม่สำเร็จ',
  not_found: 'ส่งคำขอไม่สำเร็จ',
  not_allowed: 'ส่งคำขอไม่สำเร็จ',
  unauthenticated: 'ส่งคำขอไม่สำเร็จ',
};

function messagesFor(issues: RuleIssue[], field: FieldKey, visible: boolean): string[] {
  return visible ? issuesForField(issues, field).map((item) => item.message) : [];
}

/** ขั้นที่ 2: กรอกข้อมูลผู้จอง อ่านเงื่อนไข แล้วส่งคำขอ */
export function DetailsStep({ headingRef }: { headingRef: RefObject<HTMLHeadingElement> }) {
  const { draft, updateDraft } = useBookingDraft();
  const { bookings, createBooking } = useBookingData();
  const { mode, sandbox } = useDataSource();
  const now = useNow();
  const showToast = useToast();

  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const { feedbackRef, focusFeedback } = useFeedbackFocus();

  const room = draft.roomId ? findRoom(draft.roomId) : undefined;
  const selection = toConfirmedSelection(draft.selection);

  const input = useMemo<BookingRequestInput>(
    () => ({
      roomId: draft.roomId ?? '',
      selection: draft.selection,
      attendeeCount: draft.attendeeCount,
      customer: draft.customer,
      note: draft.note,
      channel: 'web',
    }),
    [draft.roomId, draft.selection, draft.attendeeCount, draft.customer, draft.note],
  );

  const issues = useMemo(
    () => [
      ...validateBookingRequest(input, { rooms, bookings, rules: businessRules, now }),
      ...validateTermsAccepted(draft.acceptTerms),
    ],
    [input, bookings, now, draft.acceptTerms],
  );
  const formIssues = issues.filter((item) => item.field in FORM_FIELD_IDS);
  const slotIssues = issues.filter((item) => !(item.field in FORM_FIELD_IDS));

  const backToSearch = () => updateDraft({ step: 'search', roomId: null });
  const showResult = (booking: Booking) => {
    rememberBooking(booking.id);
    showToast('success', `ส่งคำขอจอง ${booking.id} แล้ว`);
    updateDraft({ step: 'result', resultBookingId: booking.id, note: '', acceptTerms: false });
  };
  useLateConfirmation(failure, showResult);

  if (!room || !selection) {
    return (
      <section className="step">
        <h2 ref={headingRef} tabIndex={-1} className="step-title">
          ยังไม่ได้เลือกห้อง
        </h2>
        <Alert
          tone="warning"
          title="เลือกเวลาและห้องก่อนกรอกข้อมูล"
          actions={<Button onClick={backToSearch}>กลับไปเลือกห้อง</Button>}
        />
      </section>
    );
  }

  const quote = quotePrice(room.pricePerHour, selection.durationMinutes, businessRules);
  const isVisible = (field: FieldKey) => hasSubmitted || touched[field] === true;
  const markTouched = (field: FieldKey) => setTouched((previous) => ({ ...previous, [field]: true }));
  const updateCustomer = (patch: Partial<CustomerContact>) =>
    updateDraft({ customer: { ...draft.customer, ...patch } });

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
      showResult(await createBooking(input, { kind: 'customer' }));
    } catch (error) {
      setFailure(toApiError(error));
      setIsSaving(false);
      focusFeedback();
    }
  }

  const termsErrors = messagesFor(issues, 'acceptTerms', isVisible('acceptTerms'));
  // ระหว่างบันทึก ช่วงเวลาที่เพิ่งกันให้รายการนี้อาจมาถึงหน้าจอก่อนคำตอบ จึงยังไม่ถือว่าห้องถูกคนอื่นจอง
  const showSlotProblem = slotIssues.length > 0 && !isSaving && failure?.kind !== 'conflict';
  const showFormSummary = hasSubmitted && formIssues.length > 0 && !failure;

  return (
    <section className="step" aria-labelledby="details-step-title">
      <h2 ref={headingRef} tabIndex={-1} className="step-title" id="details-step-title">
        กรอกข้อมูลผู้จอง แล้วส่งคำขอ
      </h2>

      <div className="details-layout">
        <SelectionSummary
          room={room}
          selection={selection}
          attendeeCount={draft.attendeeCount}
          quote={quote}
          onEdit={backToSearch}
        />

        <form className="details-form card" onSubmit={handleSubmit} noValidate>
          <div ref={feedbackRef} tabIndex={-1} className="feedback-slot">
            {failure && (
              <Alert
                tone="error"
                title={FAILURE_TITLES[failure.kind]}
                actions={
                  failure.kind === 'conflict' ? (
                    <Button icon="arrowLeft" onClick={backToSearch}>
                      เลือกเวลาหรือห้องใหม่
                    </Button>
                  ) : undefined
                }
              >
                {failure.message}
              </Alert>
            )}

            {showSlotProblem && (
              <Alert
                tone="warning"
                title="เวลาหรือห้องที่เลือกจองไม่ได้แล้ว"
                actions={
                  <Button icon="arrowLeft" onClick={backToSearch}>
                    กลับไปเลือกใหม่
                  </Button>
                }
              >
                <ul className="plain-list">
                  {slotIssues.map((item) => (
                    <li key={item.code}>{item.message}</li>
                  ))}
                </ul>
              </Alert>
            )}

            {showFormSummary && (
              <Alert tone="error" title={`แก้ไข ${formIssues.length} จุดก่อนส่งคำขอ`}>
                {/* role="list": บางโปรแกรมอ่านหน้าจอเลิกประกาศว่าเป็นรายการเมื่อ list-style เป็น none */}
                <ul className="plain-list plain-list--links" role="list">
                  {formIssues.map((item) => (
                    <li key={item.code}>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => document.getElementById(FORM_FIELD_IDS[item.field] ?? '')?.focus()}
                      >
                        {item.message}
                      </button>
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
          </div>

          <fieldset className="fieldset">
            <legend className="card__title">ข้อมูลผู้จอง</legend>
            {mode === 'firestore' && !sandbox && (
              <p className="field__hint">เว็บนี้ยังเป็นต้นแบบ โปรดใช้ชื่อและเบอร์โทรสมมติแทนข้อมูลจริง</p>
            )}
            <Field
              id="booking-name"
              label="ชื่อผู้จอง"
              errors={messagesFor(issues, 'customerName', isVisible('customerName'))}
            >
              {(control) => (
                <input
                  {...control}
                  className="input"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={80}
                  value={draft.customer.name}
                  onChange={(event) => updateCustomer({ name: event.target.value })}
                  onBlur={() => markTouched('customerName')}
                />
              )}
            </Field>

            <Field
              id="booking-phone"
              label="เบอร์โทร"
              hint="ร้านใช้ติดต่อกลับเพื่อยืนยัน และใช้คู่กับรหัสการจองเมื่อค้นหารายการ"
              errors={messagesFor(issues, 'customerPhone', isVisible('customerPhone'))}
            >
              {(control) => (
                <input
                  {...control}
                  className="input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  maxLength={20}
                  placeholder="081 234 5678"
                  value={draft.customer.phone}
                  onChange={(event) => updateCustomer({ phone: event.target.value })}
                  onBlur={() => markTouched('customerPhone')}
                />
              )}
            </Field>

            <Field
              id="booking-line"
              label="ชื่อ LINE"
              optional
              hint="ถ้าเคยทักร้านทาง LINE ใส่ชื่อที่ใช้ในแชต พนักงานจะหาแชตเดิมได้เร็วขึ้น"
            >
              {(control) => (
                <input
                  {...control}
                  className="input"
                  type="text"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={60}
                  value={draft.customer.lineName}
                  onChange={(event) => updateCustomer({ lineName: event.target.value })}
                />
              )}
            </Field>

            <Field id="booking-note" label="หมายเหตุถึงร้าน" optional hint="เช่น ต้องการจัดโต๊ะแบบใด หรืออุปกรณ์เพิ่ม">
              {(control) => (
                <textarea
                  {...control}
                  className="input textarea"
                  rows={3}
                  maxLength={300}
                  value={draft.note}
                  onChange={(event) => updateDraft({ note: event.target.value })}
                />
              )}
            </Field>
          </fieldset>

          <section className="conditions" aria-labelledby="conditions-title">
            <h3 className="conditions__title" id="conditions-title">
              เงื่อนไขการจอง
            </h3>
            <ul className="conditions__list">
              {listBookingConditions(businessRules, quote.deposit).map((condition) => (
                <li key={condition}>{condition}</li>
              ))}
            </ul>
            <label className="checkbox-row" htmlFor="booking-terms">
              <input
                id="booking-terms"
                type="checkbox"
                required
                checked={draft.acceptTerms}
                aria-invalid={termsErrors.length > 0 ? true : undefined}
                aria-describedby="booking-terms-error"
                onChange={(event) => {
                  updateDraft({ acceptTerms: event.target.checked });
                  markTouched('acceptTerms');
                }}
              />
              <span>อ่านและยอมรับเงื่อนไขการจองแล้ว</span>
            </label>
            <FieldErrors id="booking-terms-error" errors={termsErrors} />
          </section>

          <div className="cta">
            <Button type="submit" variant="cta" wide loading={isSaving}>
              {isSaving ? 'กำลังส่งคำขอ' : 'ส่งคำขอจอง'}
            </Button>
            <p className="cta__note">ยังไม่มีการเรียกเก็บเงินในขั้นตอนนี้</p>
          </div>
        </form>
      </div>
    </section>
  );
}
