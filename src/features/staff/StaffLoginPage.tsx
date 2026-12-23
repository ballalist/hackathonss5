import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { toApiError } from '../../services/apiError';
import { useDataSource } from '../../state/dataSource';
import { staffAuth } from '../../state/services';
import { useToast } from '../../state/ToastProvider';

export const STAFF_LOGIN_TITLE_ID = 'staff-login-title';

/**
 * ฟอร์มเข้าสู่ระบบของพนักงานและเจ้าของร้าน แสดงแทนหน้าพนักงานเมื่อยังไม่เข้าสู่ระบบ
 * บัญชีที่เข้าสู่ระบบคือผู้ทำรายการ: ชื่อถูกบันทึกในประวัติของทุกรายการ (R02)
 * และมีเพียงบัญชีเจ้าของร้านที่บันทึกผลตัดสินได้ (R03)
 */
export function StaffLoginPage() {
  const showToast = useToast();
  const { mode } = useDataSource();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [failureMessage, setFailureMessage] = useState('');
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const failureRef = useRef<HTMLDivElement>(null);

  /** เหตุผลที่ถูกพากลับมาหน้านี้ เช่น การเข้าสู่ระบบหมดเวลา */
  const signedOutReason = staffAuth.getNotice();
  const usernameMissing = username.trim() === '';
  const passwordMissing = password === '';

  // ย้ายโฟกัสมาที่ข้อความแจ้งเพื่อให้โปรแกรมอ่านหน้าจออ่านเหตุผลครบ ก่อนผู้ใช้กลับไปแก้ช่องกรอก
  useEffect(() => {
    if (failureMessage) failureRef.current?.focus();
  }, [failureMessage]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setHasSubmitted(true);
    setFailureMessage('');
    if (usernameMissing || passwordMissing) {
      (usernameMissing ? usernameRef : passwordRef).current?.focus();
      return;
    }

    setIsSigningIn(true);
    try {
      const member = await staffAuth.signIn(username, password);
      // สำเร็จแล้วหน้านี้ถูกแทนด้วยหน้าพนักงานทันที จึงไม่ต้องคืนสถานะของฟอร์ม
      showToast('success', `เข้าสู่ระบบแล้ว: ${member.name}`);
    } catch (error) {
      const failure = toApiError(error);
      // รหัสผ่านผิดให้พิมพ์ใหม่ ส่วนเครือข่ายขัดข้องเก็บสิ่งที่กรอกไว้ให้กดส่งซ้ำได้
      if (failure.kind === 'unauthenticated') setPassword('');
      setHasSubmitted(false);
      setFailureMessage(failure.message);
      setIsSigningIn(false);
    }
  }

  return (
    <div className="page staff-login">
      <header className="page__head">
        <span
          className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-lg bg-primary-100 text-primary-700"
          aria-hidden="true"
        >
          <Icon name="lock" size={24} />
        </span>
        <h1 className="page__title" id={STAFF_LOGIN_TITLE_ID} tabIndex={-1}>
          เข้าสู่ระบบพนักงาน
        </h1>
        <p className="page__lead">
          สำหรับพนักงานหน้าร้านและเจ้าของร้าน ลูกค้า<a href="#book">จองห้อง</a>และดู
          <a href="#my-bookings">การจองของฉัน</a>ได้โดยไม่ต้องเข้าสู่ระบบ
        </p>
      </header>

      <form
        className="card staff-login__form"
        aria-labelledby={STAFF_LOGIN_TITLE_ID}
        onSubmit={handleSubmit}
        noValidate
      >
        {signedOutReason && !failureMessage && (
          <Alert tone="warning" title="การเข้าสู่ระบบสิ้นสุดแล้ว">
            {signedOutReason}
          </Alert>
        )}
        {failureMessage && (
          <Alert ref={failureRef} tone="error" title="เข้าสู่ระบบไม่สำเร็จ">
            {failureMessage}
          </Alert>
        )}
        <Field id="staff-username" label="ชื่อผู้ใช้" errors={hasSubmitted && usernameMissing ? ['กรอกชื่อผู้ใช้'] : []}>
          {(control) => (
            <input
              {...control}
              ref={usernameRef}
              className="input"
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          )}
        </Field>
        <Field id="staff-password" label="รหัสผ่าน" errors={hasSubmitted && passwordMissing ? ['กรอกรหัสผ่าน'] : []}>
          {(control) => (
            <input
              {...control}
              ref={passwordRef}
              className="input"
              type={isPasswordShown ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
        <label className="checkbox-row" htmlFor="staff-show-password">
          <input
            id="staff-show-password"
            type="checkbox"
            checked={isPasswordShown}
            onChange={(event) => setIsPasswordShown(event.target.checked)}
          />
          <span>แสดงรหัสผ่าน</span>
        </label>
        <Button type="submit" variant="primary" wide loading={isSigningIn}>
          {isSigningIn ? 'กำลังเข้าสู่ระบบ' : 'เข้าสู่ระบบ'}
        </Button>
      </form>

      <p className="staff-login__note">
        ต้นแบบนี้ใช้บัญชีสาธิตซึ่งระบุไว้ใน README ของ repo{' '}
        {mode === 'firestore'
          ? 'ฐานข้อมูลเป็นผู้ตรวจรหัสผ่าน และตรวจสิทธิ์ทุกครั้งที่อ่านหรือแก้รายการจอง ระบบจริงต้องใช้บัญชีรายคนที่ไม่เปิดเผยรหัสผ่าน'
          : 'และตรวจรหัสผ่านในเบราว์เซอร์ ระบบจริงต้องตรวจที่เซิร์ฟเวอร์'}
      </p>
    </div>
  );
}
