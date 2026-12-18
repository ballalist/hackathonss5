/**
 * ตัวเชื่อมกับหน้าโฮสต์ของ Claude Artifact
 * เมื่อเผยแพร่เวอร์ชันใหม่ โฮสต์จะโหลดหน้าใหม่ให้ทุกคนที่เปิดอยู่ ตัวเชื่อมนี้ส่งแบบร่างที่กำลังกรอก
 * ให้โฮสต์เก็บไว้และรับคืนตอนเริ่มใหม่ เมื่อรันเป็นเว็บปกติ (ไม่มี window.claude) จะไม่ทำอะไร
 */
interface ClaudeHotReload {
  ready?: (start: (restored: unknown) => void) => void;
  snapshot?: (getState: () => unknown) => void;
  data?: unknown;
}

function getHotReload(): ClaudeHotReload | undefined {
  return (window as unknown as { claude?: { hot?: ClaudeHotReload } }).claude?.hot;
}

let latestSnapshot: unknown = null;

/** บันทึกสถานะล่าสุดที่ควรกู้คืนได้ ต้องเป็น JSON ล้วนและไม่มีข้อมูลลับ */
export function publishSnapshot(state: unknown): void {
  latestSnapshot = state;
}

export function bootWithHostState(start: (restored: unknown) => void): void {
  const hot = getHotReload();
  hot?.snapshot?.(() => latestSnapshot);
  if (hot?.ready) {
    hot.ready(start);
  } else {
    start(hot?.data ?? null);
  }
}
