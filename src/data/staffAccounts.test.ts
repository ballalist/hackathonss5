import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import { StaffAuth } from '../services/staffAuth';
import { MemoryStorage } from '../services/storage';
import { staffMembers } from './staff';
import { demoStaffAccounts } from './staffAccounts';

describe('บัญชีสาธิตของหน้าพนักงาน', () => {
  it('ผู้ทำรายการทุกคนมีบัญชีของตัวเองหนึ่งบัญชี และชื่อผู้ใช้ไม่ซ้ำกัน', () => {
    expect(demoStaffAccounts.map((account) => account.staffId).sort()).toEqual(
      staffMembers.map((member) => member.id).sort(),
    );
    expect(new Set(demoStaffAccounts.map((account) => account.username)).size).toBe(demoStaffAccounts.length);
  });

  it('ชื่อผู้ใช้อยู่ในรูปแบบที่ระบบแปลงก่อนเทียบ (ตัวพิมพ์เล็ก ไม่มีช่องว่าง)', () => {
    for (const { username } of demoStaffAccounts) {
      expect(username).toMatch(/^[a-z0-9._-]+$/);
    }
  });

  it('ทุกบัญชีเข้าสู่ระบบได้ และได้ผู้ทำรายการของบัญชีนั้น', async () => {
    for (const account of demoStaffAccounts) {
      const auth = new StaffAuth({
        accounts: demoStaffAccounts,
        staff: staffMembers,
        storage: new MemoryStorage(),
        latencyMs: 0,
      });
      const member = await auth.signIn(account.username, account.password);
      expect(member.id).toBe(account.staffId);
    }
  });

  it('README แสดงชื่อผู้ใช้และรหัสผ่านของทุกบัญชี ตรงกับที่ระบบใช้', () => {
    for (const { username, password } of demoStaffAccounts) {
      expect(readme).toContain(`| \`${username}\` | \`${password}\` |`);
    }
  });
});
