import { describe, expect, it, vi } from 'vitest';
import type { StaffAccount } from '../data/staffAccounts';
import { staffMembers } from '../data/staff';
import { ApiError, type DemoFlag } from './apiError';
import { staffKeyFor } from './firestore/bookingDoc';
import { STAFF_SESSION_STORAGE_KEY, StaffAuth, type StaffSessionRemote } from './staffAuth';
import { type KeyValueStorage, MemoryStorage } from './storage';

/** บัญชีเฉพาะของชุดทดสอบนี้ ไม่ผูกกับค่าของบัญชีสาธิต */
const ACCOUNTS: StaffAccount[] = [
  { username: 'morning', password: 'Kae-Chao 09', staffId: 'staff-morning' },
  { username: 'owner', password: 'Jao-Kong 20', staffId: 'owner-nan' },
];

function setup(storage: KeyValueStorage | null = new MemoryStorage()) {
  const flags = new Set<DemoFlag>();
  const createAuth = () =>
    new StaffAuth({
      accounts: ACCOUNTS,
      staff: staffMembers,
      storage,
      latencyMs: 0,
      demo: { consume: (flag) => flags.delete(flag) },
    });
  return { auth: createAuth(), createAuth, storage, flags };
}

async function expectApiError(promise: Promise<unknown>, kind: ApiError['kind']): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).kind).toBe(kind);
  return error as ApiError;
}

describe('StaffAuth.signIn', () => {
  it('ชื่อผู้ใช้และรหัสผ่านถูก: ได้ผู้ทำรายการของบัญชีนั้น และแจ้งผู้ที่ติดตามสถานะ', async () => {
    const { auth } = setup();
    let notifications = 0;
    auth.subscribe(() => {
      notifications += 1;
    });
    expect(auth.getSession()).toBeNull();
    expect(auth.currentStaffId()).toBeNull();

    const member = await auth.signIn('owner', 'Jao-Kong 20');

    expect(member).toMatchObject({ id: 'owner-nan', role: 'owner' });
    expect(auth.getSession()).toEqual({ staffId: 'owner-nan' });
    expect(auth.currentStaffId()).toBe('owner-nan');
    expect(notifications).toBe(1);
  });

  it('ชื่อผู้ใช้ไม่สนตัวพิมพ์เล็กใหญ่และช่องว่างหัวท้าย แต่รหัสผ่านต้องตรงทุกตัวอักษร', async () => {
    const { auth } = setup();
    await expectApiError(auth.signIn('morning', 'kae-chao 09'), 'unauthenticated');
    await expectApiError(auth.signIn('morning', ' Kae-Chao 09'), 'unauthenticated');
    expect(auth.getSession()).toBeNull();

    const member = await auth.signIn('  Morning ', 'Kae-Chao 09');
    expect(member.id).toBe('staff-morning');
  });

  it('รหัสผ่านผิดกับชื่อผู้ใช้ที่ไม่มี ได้ข้อความเดียวกัน และยังไม่เข้าสู่ระบบ', async () => {
    const { auth, storage } = setup();
    const wrongPassword = await expectApiError(auth.signIn('owner', 'Kae-Chao 09'), 'unauthenticated');
    const unknownUser = await expectApiError(auth.signIn('nobody', 'Jao-Kong 20'), 'unauthenticated');
    const blank = await expectApiError(auth.signIn('', ''), 'unauthenticated');

    expect(unknownUser.message).toBe(wrongPassword.message);
    expect(blank.message).toBe(wrongPassword.message);
    expect(auth.getSession()).toBeNull();
    expect(storage?.getItem(STAFF_SESSION_STORAGE_KEY)).toBeNull();
  });

  it('บัญชีที่ชี้ไปยังผู้ทำรายการซึ่งไม่มีในระบบ เข้าสู่ระบบไม่ได้', async () => {
    const auth = new StaffAuth({
      accounts: [{ username: 'ghost', password: 'Mai-Mee 00', staffId: 'ลาออกแล้ว' }],
      staff: staffMembers,
      storage: new MemoryStorage(),
      latencyMs: 0,
    });
    await expectApiError(auth.signIn('ghost', 'Mai-Mee 00'), 'unauthenticated');
  });

  it('คำขอล้มเหลวเพราะเครือข่าย: แจ้งข้อผิดพลาด ยังไม่เข้าสู่ระบบ แล้วลองใหม่สำเร็จ', async () => {
    const { auth, flags } = setup();
    flags.add('failNextRequest');
    await expectApiError(auth.signIn('morning', 'Kae-Chao 09'), 'network');
    expect(auth.getSession()).toBeNull();

    await auth.signIn('morning', 'Kae-Chao 09');
    expect(auth.currentStaffId()).toBe('staff-morning');
  });

  it('เบราว์เซอร์ปิดกั้นที่เก็บ: เข้าและออกจากระบบได้โดยจำไว้ในหน่วยความจำ', async () => {
    const { auth } = setup(null);
    await auth.signIn('morning', 'Kae-Chao 09');
    expect(auth.currentStaffId()).toBe('staff-morning');
    auth.signOut();
    expect(auth.getSession()).toBeNull();
  });
});

describe('StaffAuth สถานะเข้าสู่ระบบ', () => {
  it('โหลดหน้าใหม่ในแท็บเดิม: ยังเข้าสู่ระบบอยู่', async () => {
    const { auth, createAuth } = setup();
    await auth.signIn('morning', 'Kae-Chao 09');
    expect(createAuth().getSession()).toEqual({ staffId: 'staff-morning' });
  });

  it('คืนสถานะเดิมจนกว่าจะเปลี่ยน เพื่อให้หน้าจอที่ติดตามอยู่ไม่วาดซ้ำโดยไม่จำเป็น', async () => {
    const { auth } = setup();
    await auth.signIn('morning', 'Kae-Chao 09');
    expect(auth.getSession()).toBe(auth.getSession());
  });

  it('ออกจากระบบ: ลบสถานะที่เก็บไว้ แจ้งผู้ที่ติดตาม และหน้าที่โหลดใหม่ไม่เข้าสู่ระบบเอง', async () => {
    const { auth, createAuth, storage } = setup();
    await auth.signIn('owner', 'Jao-Kong 20');
    let notifications = 0;
    const unsubscribe = auth.subscribe(() => {
      notifications += 1;
    });

    auth.signOut();

    expect(auth.getSession()).toBeNull();
    expect(notifications).toBe(1);
    expect(storage?.getItem(STAFF_SESSION_STORAGE_KEY)).toBeNull();
    expect(createAuth().getSession()).toBeNull();

    unsubscribe();
    await auth.signIn('owner', 'Jao-Kong 20');
    expect(notifications).toBe(1);
  });

  it('สถานะที่เก็บไว้ซึ่งอ่านไม่ได้หรือไม่ตรงกับบัญชีในระบบ ถูกทิ้ง', () => {
    const unusable = [
      'ไม่ใช่ JSON',
      JSON.stringify('staff-morning'),
      JSON.stringify({ staffId: 42 }),
      JSON.stringify({ staffId: 'ไม่มีในระบบ' }),
      // มีชื่อในรายชื่อผู้ทำรายการ แต่ไม่มีบัญชีให้เข้าสู่ระบบ
      JSON.stringify({ staffId: 'staff-afternoon' }),
    ];
    for (const raw of unusable) {
      const storage = new MemoryStorage();
      storage.setItem(STAFF_SESSION_STORAGE_KEY, raw);
      const { auth } = setup(storage);
      expect(auth.getSession(), raw).toBeNull();
    }
  });
});

describe('StaffAuth เมื่อฐานข้อมูลเป็นผู้ตรวจสิทธิ์', () => {
  function setupRemote() {
    const storage = new MemoryStorage();
    const opened: { staffId: string; key: string }[] = [];
    const remote: StaffSessionRemote = {
      open: vi.fn(async (staffId: string, key: string) => {
        if (key !== staffKeyFor('owner', 'Jao-Kong 20')) throw new ApiError('unauthenticated', 'ไม่ถูกต้อง');
        opened.push({ staffId, key });
      }),
      isOpen: vi.fn(async () => opened.length > 0),
      close: vi.fn(async () => undefined),
    };
    const auth = new StaffAuth({ accounts: ACCOUNTS, staff: staffMembers, storage, remote: async () => remote });
    return { auth, remote, storage };
  }

  it('ส่งตัวพิสูจน์แทนรหัสผ่าน และเข้าสู่ระบบเมื่อฐานข้อมูลรับเท่านั้น', async () => {
    const { auth, remote } = setupRemote();
    await expectApiError(auth.signIn('owner', 'wrong'), 'unauthenticated');
    expect(auth.getSession()).toBeNull();

    await auth.signIn(' Owner ', 'Jao-Kong 20');
    expect(auth.currentStaffId()).toBe('owner-nan');
    expect(JSON.stringify(vi.mocked(remote.open).mock.calls)).not.toContain('Jao-Kong');
  });

  it('ชื่อผู้ใช้ที่ไม่มีไม่ถูกส่งไปที่ฐานข้อมูล', async () => {
    const { auth, remote } = setupRemote();
    await expectApiError(auth.signIn('nobody', 'Jao-Kong 20'), 'unauthenticated');
    expect(remote.open).not.toHaveBeenCalled();
  });

  it('ยังต่อฐานข้อมูลไม่ได้: แจ้งว่าเครือข่ายมีปัญหา ไม่ใช่รหัสผ่านผิด', async () => {
    const auth = new StaffAuth({
      accounts: ACCOUNTS,
      staff: staffMembers,
      storage: null,
      remote: () => Promise.reject(new ApiError('network', 'เชื่อมต่อไม่ได้')),
    });
    await expectApiError(auth.signIn('owner', 'Jao-Kong 20'), 'network');
    expect(auth.getSession()).toBeNull();
  });

  it('ออกจากระบบปิดสิทธิ์ที่ฐานข้อมูลด้วย', async () => {
    const { auth, remote } = setupRemote();
    await auth.signIn('owner', 'Jao-Kong 20');
    auth.signOut();
    expect(auth.getSession()).toBeNull();
    await vi.waitFor(() => expect(remote.close).toHaveBeenCalledTimes(1));
    auth.signOut();
    expect(remote.close).toHaveBeenCalledTimes(1);
  });

  it('สิทธิ์หมดอายุ: กลับไปหน้าเข้าสู่ระบบพร้อมเหตุผล ซึ่งหายไปเมื่อเข้าสู่ระบบใหม่', async () => {
    const { auth, storage } = setupRemote();
    auth.expire();
    expect(auth.getNotice()).toBe('');
    await auth.signIn('owner', 'Jao-Kong 20');
    auth.expire();
    expect(auth.getSession()).toBeNull();
    expect(storage.getItem(STAFF_SESSION_STORAGE_KEY)).toBeNull();
    expect(auth.getNotice()).not.toBe('');
    await auth.signIn('owner', 'Jao-Kong 20');
    expect(auth.getNotice()).toBe('');
  });
});
