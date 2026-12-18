import type { Actor, Shift, StaffMember } from '../domain/types';

/** ผู้ทำรายการตามที่พี่แนนเล่า: พนักงานหน้าร้าน 2 กะ และเจ้าของร้าน (R02, R03) */
export const staffMembers: StaffMember[] = [
  { id: 'staff-morning', name: 'พนักงานกะเช้า', role: 'staff', shift: 'morning' },
  { id: 'staff-afternoon', name: 'พนักงานกะบ่าย', role: 'staff', shift: 'afternoon' },
  { id: 'owner-nan', name: 'พี่แนน (เจ้าของร้าน)', role: 'owner', shift: null },
];

export function findStaff(staffId: string): StaffMember | undefined {
  return staffMembers.find((member) => member.id === staffId);
}

export function staffIdForShift(shift: Shift): string {
  return shift === 'morning' ? 'staff-morning' : 'staff-afternoon';
}

export function describeActor(actor: Actor): string {
  if (actor.kind === 'customer') return 'ลูกค้า';
  return findStaff(actor.staffId)?.name ?? 'พนักงาน';
}
