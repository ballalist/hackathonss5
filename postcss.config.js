import { fileURLToPath } from 'node:url';

/**
 * Vite ส่ง CSS ทุกไฟล์ผ่าน PostCSS: Tailwind สร้างคลาสจาก tailwind.config.ts แล้ว Autoprefixer เติม prefix ของเบราว์เซอร์
 * ระบุที่อยู่ของ tailwind.config.ts ตรง ๆ เพราะ Tailwind หาไฟล์ตั้งค่าจากโฟลเดอร์ที่สั่งรัน ไม่ใช่จากโฟลเดอร์ของโปรเจกต์
 * ถ้าไม่ระบุ การสั่ง vite จากโฟลเดอร์อื่น (เช่น `vite ss4-bond`) จะหาไฟล์ตั้งค่าไม่เจอและ build ไม่ผ่าน
 */
export default {
  plugins: {
    tailwindcss: { config: fileURLToPath(new URL('./tailwind.config.ts', import.meta.url)) },
    autoprefixer: {},
  },
};
