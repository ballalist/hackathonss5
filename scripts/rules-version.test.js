import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RULES_FILE, computeStamp, readStamp, stampRules } from './rules-version.mjs';

const rules = readFileSync(RULES_FILE, 'utf8');

describe('เลขรุ่นของ firestore.rules', () => {
  it('ตรงกับเนื้อหาของไฟล์ (ไม่ตรง = แก้กติกาแล้วลืมรัน npm run rules:stamp)', () => {
    expect(readStamp(rules)).toBe(computeStamp(rules));
  });

  it('เปลี่ยนเมื่อกติกาเปลี่ยน แต่ไม่เปลี่ยนตามการขึ้นบรรทัดใหม่ของ Windows', () => {
    expect(computeStamp(rules.replace('allow create', 'allow write'))).not.toBe(computeStamp(rules));
    const unixText = rules.replace(/\r\n/g, '\n');
    expect(computeStamp(unixText.replace(/\n/g, '\r\n'))).toBe(computeStamp(unixText));
  });

  it('ปรับเลขซ้ำแล้วได้ไฟล์เดิม', () => {
    expect(stampRules(stampRules(rules))).toBe(stampRules(rules));
  });
});
