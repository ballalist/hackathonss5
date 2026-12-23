import { Channel, Metadata, status } from '@grpc/grpc-js';

/**
 * จำลองเครือข่ายที่ขาดระหว่างหน้าเว็บกับฐานข้อมูล ให้ชุดทดสอบที่ต่อกับตัวจำลอง
 * SDK ของ Firestore ใน Node.js คุยกับฐานข้อมูลผ่าน gRPC จึงดักที่ช่องทางของ gRPC (มากับ SDK) โค้ดของ SDK กับของเว็บทำงานจริงทั้งหมด
 */

/**
 * สิ่งที่เกิดกับคำสั่งบันทึก (Commit) ครั้งถัดไป
 * - request-lost  คำขอไปไม่ถึงฐานข้อมูล หน้าเว็บรู้ว่าต่อไม่ติด
 * - reply-lost    ฐานข้อมูลบันทึกแล้ว แต่คำตอบหายระหว่างทาง หน้าเว็บเห็นเหมือน request-lost ทุกอย่าง
 * - no-answer     คำขอไปไม่ถึงฐานข้อมูล และเงียบไปจนหน้าเว็บเลิกรอ
 */
type CommitFault = 'request-lost' | 'reply-lost' | 'no-answer';

interface ReceivedStatus {
  code: status;
  details: string;
  metadata: Metadata;
}

interface Listener {
  onReceiveMetadata(metadata: Metadata): void;
  onReceiveMessage(message: Buffer): void;
  onReceiveStatus(received: ReceivedStatus): void;
}

type Call = ReturnType<Channel['createCall']>;
type CreateCall = (this: Channel, ...args: Parameters<Channel['createCall']>) => Call;

/** SDK บนเว็บเลิกรอคำขอที่เงียบไปหลัง 15 วินาที ที่นี่ย่อให้ชุดทดสอบไม่ต้องรอนาน */
export const NO_ANSWER_MS = 2_500;

const COMMIT = '/google.firestore.v1.Firestore/Commit';
const BATCH_GET = '/google.firestore.v1.Firestore/BatchGetDocuments';

const createCall: CreateCall = Channel.prototype.createCall;
let faults: CommitFault[] = [];
let onAllFaultsUsed: () => void = () => undefined;
let isDown = false;
let readDelayMs = 0;
let commitCount = 0;

const failed = (code: status): ReceivedStatus => ({
  code,
  details: 'จำลองเครือข่ายขาด',
  metadata: new Metadata(),
});

/** คำขอที่ไม่ได้ออกจากเครื่องเลย SDK ได้รับแจ้งว่าล้มเหลวหลังเวลาที่กำหนด */
function unsentCall(code: status, afterMs = 0): Call {
  const ignore = () => undefined;
  const call = {
    start: (_metadata: Metadata, listener: Listener) => {
      setTimeout(() => listener.onReceiveStatus(failed(code)), afterMs);
    },
    sendMessageWithContext: ignore,
    startRead: ignore,
    halfClose: ignore,
    cancelWithStatus: ignore,
    setCredentials: ignore,
    getPeer: () => '',
    getCallNumber: () => 0,
  };
  return call as unknown as Call;
}

function loseReply(call: Call): Call {
  const start = call.start.bind(call);
  call.start = (metadata, listener) =>
    start(metadata, {
      ...listener,
      onReceiveStatus: (received) =>
        listener.onReceiveStatus(received.code === status.OK ? failed(status.UNAVAILABLE) : received),
    });
  return call;
}

/** คำตอบมาถึงช้า แต่ครบและเรียงลำดับเดิม */
function delayReply(call: Call, delayMs: number): Call {
  const start = call.start.bind(call);
  call.start = (metadata, listener) =>
    start(metadata, {
      onReceiveMetadata: (value) => setTimeout(() => listener.onReceiveMetadata(value), delayMs),
      onReceiveMessage: (value) => setTimeout(() => listener.onReceiveMessage(value), delayMs),
      onReceiveStatus: (value) => setTimeout(() => listener.onReceiveStatus(value), delayMs),
    });
  return call;
}

function takeFault(method: string): CommitFault | undefined {
  if (method !== COMMIT || faults.length === 0) return undefined;
  const fault = faults.shift();
  if (faults.length === 0) onAllFaultsUsed();
  return fault;
}

const createUnreliableCall: CreateCall = function (...args) {
  const [method] = args;
  const fault = takeFault(method);
  if (fault === 'no-answer') return unsentCall(status.DEADLINE_EXCEEDED, NO_ANSWER_MS);
  if (fault === 'request-lost' || (isDown && (method === COMMIT || method === BATCH_GET))) {
    return unsentCall(status.UNAVAILABLE);
  }
  if (method === COMMIT) commitCount += 1;
  const call = createCall.apply(this, args);
  if (method === BATCH_GET && readDelayMs > 0) return delayReply(call, readDelayMs);
  return fault === 'reply-lost' ? loseReply(call) : call;
};

/**
 * ให้คำสั่งบันทึกครั้งถัด ๆ ไปมีปัญหาตามลำดับที่ระบุ ครั้งหลังจากนั้นทำงานปกติ
 * promise ที่คืนเสร็จเมื่อปัญหาที่ระบุเกิดครบแล้ว (SDK ลองส่งใหม่หลังจากนั้นอย่างน้อยครึ่งวินาที)
 */
export function breakNextCommits(...next: CommitFault[]): Promise<void> {
  faults = next;
  commitCount = 0;
  Channel.prototype.createCall = createUnreliableCall;
  return new Promise((resolve) => {
    onAllFaultsUsed = resolve;
  });
}

/** true = transaction อ่านและบันทึกไม่ได้ทุกครั้ง จนกว่าจะเรียกด้วย false (การฟังข้อมูลยังทำงาน) */
export function setNetworkDown(down: boolean): void {
  isDown = down;
  Channel.prototype.createCall = createUnreliableCall;
}

/** ให้การอ่านใน transaction ได้คำตอบช้า */
export function setReadDelay(delayMs: number): void {
  readDelayMs = delayMs;
  Channel.prototype.createCall = createUnreliableCall;
}

/** จำนวนคำสั่งบันทึกที่ไปถึงฐานข้อมูล นับตั้งแต่ breakNextCommits */
export function commitsReceived(): number {
  return commitCount;
}

export function restoreNetwork(): void {
  faults = [];
  isDown = false;
  readDelayMs = 0;
  Channel.prototype.createCall = createCall;
}
