import { findRoom } from '../../data/rooms';
import { CHANNEL_LABELS } from '../../domain/bookingFactory';
import { STATUS_LABELS, getDisplayStatus } from '../../domain/bookingStatus';
import { formatPhone } from '../../domain/bookingValidation';
import { formatBaht } from '../../domain/pricing';
import { formatDateMedium, formatTimeRange } from '../../domain/time';
import type { Booking, ShopDateTime } from '../../domain/types';
import type { ExportRow } from '../../platform/exportRows';

function describeDeposit(booking: Booking): string {
  if (booking.depositAmount === 0) return 'ไม่มีมัดจำ';
  return `${formatBaht(booking.depositAmount)} ${booking.depositReceived ? 'รับแล้ว' : 'ยังไม่ได้รับ'}`;
}

/** รายการจองหนึ่งรายการในรูปแถวข้อความ สำหรับการส่งออกหน้าพนักงาน */
export function toExportRow(booking: Booking, now: ShopDateTime): ExportRow {
  return {
    รหัส: booking.id,
    วันที่: formatDateMedium(booking.date),
    เวลา: `${formatTimeRange(booking.startMinute, booking.endMinute)} น.`,
    ห้อง: findRoom(booking.roomId)?.name ?? booking.roomId,
    ลูกค้า: booking.customer.name,
    เบอร์โทร: formatPhone(booking.customer.phone),
    จำนวนคน: String(booking.attendeeCount),
    ช่องทาง: CHANNEL_LABELS[booking.channel],
    สถานะ: STATUS_LABELS[getDisplayStatus(booking, now)],
    มัดจำ: describeDeposit(booking),
  };
}
