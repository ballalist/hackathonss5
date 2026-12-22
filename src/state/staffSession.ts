import { useMemo, useSyncExternalStore } from 'react';
import { findStaff } from '../data/staff';
import type { Actor, StaffMember } from '../domain/types';
import { staffAuth } from './services';

/**
 * ผู้ทำรายการฝั่งร้าน คือพนักงานหรือเจ้าของร้านที่เข้าสู่ระบบอยู่
 * ชื่อนี้ถูกบันทึกในประวัติของทุกรายการที่ทำ (R02) และกำหนดว่าใครบันทึกผลตัดสินได้ (R03)
 */
export interface ActingStaff {
  member: StaffMember;
  actor: Actor;
}

/** ผู้ที่เข้าสู่ระบบอยู่ หรือ null เมื่อยังไม่เข้าสู่ระบบ */
export function useSignedInStaff(): ActingStaff | null {
  const session = useSyncExternalStore(staffAuth.subscribe, staffAuth.getSession);
  const member = session ? findStaff(session.staffId) : undefined;

  return useMemo<ActingStaff | null>(
    () => (member ? { member, actor: { kind: 'staff', staffId: member.id } } : null),
    [member],
  );
}
