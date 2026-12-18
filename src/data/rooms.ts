import type { Room } from '../domain/types';

/**
 * ห้องตัวอย่างสำหรับต้นแบบ (สมมติฐาน A01)
 * จำนวนห้อง ความจุ และราคาจริงยังไม่ได้รับการยืนยันจากพี่แนน
 */
export const rooms: Room[] = [
  {
    id: 'tab',
    name: 'Tab',
    capacity: 4,
    pricePerHour: 200,
    description: 'ห้องเล็กสำหรับคุยงานหรือสัมภาษณ์',
    amenities: ['จอ 43 นิ้ว', 'ไวท์บอร์ด'],
  },
  {
    id: 'shift',
    name: 'Shift',
    capacity: 6,
    pricePerHour: 300,
    description: 'ห้องประชุมทีมขนาดกลาง',
    amenities: ['จอ 55 นิ้ว', 'ไวท์บอร์ด', 'กล้องประชุมออนไลน์'],
  },
  {
    id: 'enter',
    name: 'Enter',
    capacity: 10,
    pricePerHour: 500,
    description: 'ห้องสำหรับประชุมลูกค้าหรือเวิร์กช็อปย่อย',
    amenities: ['โปรเจกเตอร์', 'ไวท์บอร์ด', 'ลำโพงประชุม'],
  },
  {
    id: 'ctrl',
    name: 'Ctrl',
    capacity: 16,
    pricePerHour: 800,
    description: 'ห้องใหญ่สำหรับอบรมหรือประชุมทั้งทีม',
    amenities: ['โปรเจกเตอร์', 'ไมโครโฟน 2 ตัว', 'ไวท์บอร์ด 2 ด้าน'],
  },
];

export function findRoom(roomId: string): Room | undefined {
  return rooms.find((room) => room.id === roomId);
}
