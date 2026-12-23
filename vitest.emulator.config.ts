import { defineConfig } from 'vitest/config';

/**
 * ชุดทดสอบที่ต่อกับตัวจำลอง Cloud Firestore ซึ่งใช้ firestore.rules ของ repo
 * ต้องเปิดตัวจำลองไว้ก่อน (ต้องมี Java 21 ขึ้นไป) หรือให้ Firebase CLI เปิดปิดให้:
 *   npx firebase-tools emulators:exec --only firestore --project demo-ss4-bond "npm run test:emulator"
 */
export default defineConfig({
  define: { __DATABASE_REQUIRED__: 'true' },
  test: {
    environment: 'node',
    include: ['src/**/*.emulator.test.ts'],
    // ทุกไฟล์ใช้ฐานข้อมูลจำลองตัวเดียวกัน จึงรันทีละไฟล์
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
