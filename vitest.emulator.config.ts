import { defineConfig } from 'vitest/config';

/**
 * ชุดทดสอบที่ต่อกับตัวจำลอง Cloud Firestore ซึ่งใช้ firestore.rules ของ repo
 * ต้องเปิดตัวจำลองไว้ก่อน หรือให้ Firebase CLI เปิดปิดให้ (รุ่นเดียวกับใน CI ต้องมี Java 21 ขึ้นไป):
 *   npx firebase-tools@15.24.0 emulators:exec --only firestore --project demo-ss4-bond "npm run test:emulator"
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.emulator.test.ts'],
    // ทุกไฟล์ใช้ฐานข้อมูลจำลองตัวเดียวกัน จึงรันทีละไฟล์
    fileParallelism: false,
    // ตัวจำลองอาจใช้เวลาถึง 30 วินาทีกว่าจะปล่อยเอกสารที่มีผู้เขียนพร้อมกัน (คู่มือของ Firebase Local Emulator Suite)
    testTimeout: 90_000,
    hookTimeout: 90_000,
  },
});
