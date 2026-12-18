import { useMemo, useSyncExternalStore } from 'react';
import { findStaff, staffIdForShift, staffMembers } from '../data/staff';
import { businessRules, shiftAt } from '../domain/businessRules';
import type { Actor, StaffMember } from '../domain/types';
import { useNow } from './ClockProvider';

/**
 * ผู้ทำรายการฝั่งร้าน ต้นแบบไม่มีระบบล็อกอิน จึงให้เลือกชื่อเอง
 * ค่าเริ่มต้นคือพนักงานของกะปัจจุบัน เพราะคนที่เข้าเวรเป็นผู้รับจอง (R02)
 */
let chosenStaffId: string | null = null;
const listeners = new Set<() => void>();

export function chooseActingStaff(staffId: string): void {
  if (!findStaff(staffId)) return;
  chosenStaffId = staffId;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface ActingStaff {
  member: StaffMember;
  actor: Actor;
  /** พนักงานของกะตามเวลาร้านตอนนี้ */
  onShiftMember: StaffMember;
}

export function useActingStaff(): ActingStaff {
  const now = useNow();
  const chosenId = useSyncExternalStore(subscribe, () => chosenStaffId);
  const onShiftMember = findStaff(staffIdForShift(shiftAt(now.minute, businessRules))) ?? staffMembers[0];
  const member = (chosenId ? findStaff(chosenId) : undefined) ?? onShiftMember;

  return useMemo(
    () => ({ member, actor: { kind: 'staff', staffId: member.id }, onShiftMember }),
    [member, onShiftMember],
  );
}
