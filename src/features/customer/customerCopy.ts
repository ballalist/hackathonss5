import type { BusinessRules } from '../../domain/businessRules';
import { type DisplayStatus, getAttentionFlag, isHeldNoShow } from '../../domain/bookingStatus';
import { formatBaht } from '../../domain/pricing';
import { WEEKDAY_NAMES, formatTime, formatTimeRange, isBefore } from '../../domain/time';
import type { Booking, ShopDateTime } from '../../domain/types';

/** เงื่อนไขสั้น ๆ ที่ลูกค้าควรเห็นก่อนเริ่มเลือกห้อง สร้างจากกติกาชุดเดียวกับที่ระบบใช้ตรวจ */
export function listKeyFacts(rules: BusinessRules): string[] {
  const facts = [`เปิด ${formatTimeRange(rules.openMinute, rules.closeMinute)} น.`];
  if (rules.closedWeekdays.length > 0) {
    facts.push(`ปิดทุกวัน${rules.closedWeekdays.map((weekday) => WEEKDAY_NAMES[weekday]).join(' และ ')}`);
  }
  facts.push(`จองล่วงหน้าได้ ${rules.maxAdvanceDays} วัน`);
  if (rules.depositRate > 0) {
    facts.push(`มัดจำ ${Math.round(rules.depositRate * 100)}% เมื่อร้านยืนยัน`);
  }
  facts.push(`ยกเลิกฟรีก่อน ${rules.freeCancelHours} ชม.`);
  return facts;
}

/** เงื่อนไขการจองฉบับเต็มที่ลูกค้าต้องยอมรับก่อนส่งคำขอ */
export function listBookingConditions(rules: BusinessRules, depositAmount: number): string[] {
  const conditions = ['คำขอนี้ยังไม่ใช่การยืนยัน ร้านกันห้องไว้ให้ก่อน แล้วพนักงานจะตรวจสอบและยืนยันกลับ'];
  if (depositAmount > 0) {
    conditions.push(
      `มัดจำ ${Math.round(rules.depositRate * 100)}% (${formatBaht(depositAmount)}) ชำระตามที่ร้านแจ้งเมื่อยืนยัน ส่วนที่เหลือชำระในวันใช้ห้อง`,
    );
  }
  conditions.push(
    `ยกเลิกเองได้ก่อนเวลาเริ่ม และได้มัดจำคืนเมื่อยกเลิกล่วงหน้าอย่างน้อย ${rules.freeCancelHours} ชม.`,
    `เช็กอินได้ตั้งแต่ ${rules.checkInOpensMinutesBefore} นาทีก่อนเวลาเริ่ม หากเลยเวลาเริ่ม ${rules.noShowGraceMinutes} นาทีแล้วยังไม่มา ร้านอาจบันทึกว่าไม่มาตามนัด`,
  );
  return conditions;
}

export interface StatusExplanation {
  headline: string;
  /** สิ่งที่จะเกิดขึ้นต่อไป หรือสิ่งที่ลูกค้าต้องทำ */
  nextStep: string;
}

function lastEventDetail(booking: Booking, type: Booking['history'][number]['type']): string | null {
  const events = booking.history.filter((event) => event.type === type);
  return events.length > 0 ? events[events.length - 1].detail : null;
}

/** อธิบายสถานะการจองเป็นภาษาของลูกค้า พร้อมขั้นถัดไป */
export function explainStatus(
  booking: Booking,
  status: DisplayStatus,
  now: ShopDateTime,
  rules: BusinessRules,
): StatusExplanation {
  // เวลาเลยไปแล้วแต่สถานะยังค้าง: บอกตรง ๆ แทนข้อความปกติที่ชวนให้รอ
  const overdue = getAttentionFlag(booking, now, rules);
  const hasTimeLeft = isBefore(now, booking.date, booking.endMinute);
  if (overdue?.kind === 'request_past_start') {
    return hasTimeLeft
      ? {
          headline: 'เลยเวลาเริ่มแล้ว ร้านยังไม่ได้ยืนยันคำขอนี้',
          nextStep: 'ติดต่อร้านทาง LINE พร้อมแจ้งรหัสการจอง เพื่อสอบถามสถานะ',
        }
      : {
          headline: 'เลยช่วงเวลาที่ขอจองแล้ว ร้านไม่ได้ยืนยันคำขอนี้',
          nextStep: 'คำขอนี้ใช้ไม่ได้แล้ว ส่งคำขอใหม่ หรือติดต่อร้านทาง LINE พร้อมแจ้งรหัสการจอง',
        };
  }
  if (overdue?.kind === 'overdue_check_in') {
    // หมดช่วงเวลาจองแล้วเช็กอินไม่ได้อีก จึงไม่บอกให้มาแจ้งรหัสที่ร้าน
    return hasTimeLeft
      ? {
          headline: 'เลยเวลาเริ่มแล้ว ยังไม่ได้เช็กอิน',
          nextStep: 'เมื่อมาถึงให้แจ้งรหัสการจองกับพนักงานทันที หากไม่มา ร้านอาจบันทึกว่าไม่มาตามนัด',
        }
      : {
          headline: 'เลยช่วงเวลาที่จองไว้แล้ว ไม่มีบันทึกการเข้าใช้ห้อง',
          nextStep: 'หากมีข้อสงสัยเรื่องการจองหรือมัดจำ ติดต่อร้านทาง LINE พร้อมแจ้งรหัสการจอง',
        };
  }

  switch (status) {
    case 'pending':
      return {
        headline: 'ส่งคำขอแล้ว รอร้านยืนยัน',
        nextStep:
          booking.depositAmount > 0
            ? `ร้านกันห้องไว้ให้แล้ว พนักงานจะติดต่อกลับเพื่อยืนยันและแจ้งวิธีชำระมัดจำ ${formatBaht(booking.depositAmount)}`
            : 'ร้านกันห้องไว้ให้แล้ว พนักงานจะติดต่อกลับเพื่อยืนยัน',
      };
    case 'confirmed':
      return {
        headline: 'ร้านยืนยันการจองแล้ว',
        nextStep: `เมื่อมาถึง แจ้งรหัสการจองกับพนักงานเพื่อเช็กอิน เช็กอินได้ตั้งแต่ ${formatTime(
          booking.startMinute - rules.checkInOpensMinutesBefore,
        )} น.`,
      };
    case 'checked_in':
      return { headline: 'เช็กอินแล้ว', nextStep: `ใช้ห้องได้ถึง ${formatTime(booking.endMinute)} น.` };
    case 'completed':
      return { headline: 'ใช้ห้องเสร็จแล้ว', nextStep: 'ขอบคุณที่ใช้บริการ SPACEBAR' };
    case 'cancelled':
      return {
        headline: 'การจองนี้ถูกยกเลิกแล้ว',
        nextStep: lastEventDetail(booking, 'cancelled') ?? 'ห้องถูกปล่อยให้ผู้อื่นจองได้แล้ว',
      };
    case 'no_show':
      if (isHeldNoShow(booking) && hasTimeLeft) {
        return {
          headline: 'ร้านบันทึกว่าไม่มาตามนัด แต่ยังกันห้องไว้ให้',
          nextStep: `ถ้ามาถึงก่อน ${formatTime(booking.endMinute)} น. แจ้งรหัสการจองกับพนักงานเพื่อเช็กอิน`,
        };
      }
      return {
        headline: 'ร้านบันทึกว่าไม่มาตามนัด',
        nextStep: 'หากข้อมูลไม่ถูกต้อง ติดต่อร้านทาง LINE พร้อมแจ้งรหัสการจอง',
      };
  }
}

export const PROGRESS_STEPS = ['ส่งคำขอ', 'ร้านยืนยัน', 'เช็กอิน', 'ใช้ห้องเสร็จ'];

/** ตำแหน่งบนแถบความคืบหน้า หรือ null เมื่อรายการจบด้วยการยกเลิกหรือไม่มาตามนัด */
export function progressIndex(status: DisplayStatus): number | null {
  switch (status) {
    case 'pending':
      return 1;
    case 'confirmed':
      return 2;
    case 'checked_in':
      return 3;
    case 'completed':
      return PROGRESS_STEPS.length;
    case 'cancelled':
    case 'no_show':
      return null;
  }
}
