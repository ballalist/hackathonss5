import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // ใช้ path แบบ relative เพื่อให้ไฟล์ที่ build แล้วเปิดได้จากโฟลเดอร์ย่อยหรือ Claude Artifact
  base: './',
  plugins: [react()],
  server: { port: 5173 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
