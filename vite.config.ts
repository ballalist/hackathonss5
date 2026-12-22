import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * เขียน version.json ลงในผลลัพธ์ของ build เพื่อให้ตรวจได้ว่าเว็บที่เปิดอยู่มาจาก commit ไหน
 * (ขั้น deploy ใน CI ใช้ไฟล์นี้ยืนยันว่า release ใหม่ขึ้นเครื่องจริงแล้ว)
 */
function versionFile(info: Record<string, string>): Plugin {
  return {
    name: 'spacebar-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify(info, null, 2)}\n` });
    },
  };
}

export default defineConfig(({ mode }) => {
  // อ่านตัวแปรที่ขึ้นต้นด้วย APP_ จาก environment หรือไฟล์ .env (ดูรายการใน .env.example)
  const env = loadEnv(mode, '.', 'APP_');

  return {
    // ใช้ path แบบ relative เพื่อให้ไฟล์ที่ build แล้วเปิดได้จากโฟลเดอร์ย่อยหรือ Claude Artifact
    base: './',
    plugins: [
      react(),
      versionFile({
        version: env.APP_VERSION || 'dev',
        commit: env.APP_COMMIT || 'unknown',
        builtAt: env.APP_BUILT_AT || new Date().toISOString(),
      }),
    ],
    server: { port: 5173 },
    test: {
      environment: 'node',
      // กติกาการจองอยู่ใน src ส่วน cloudflare คือ Worker ที่อยู่หน้าเว็บ
      include: ['src/**/*.test.ts', 'cloudflare/**/*.test.js'],
    },
  };
});
