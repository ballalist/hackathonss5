import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { formatDateMedium, formatTime } from '../../domain/time';
import { leaveSandbox, useDataSource } from '../../state/dataSource';
import { demoControls, useDemoState } from '../../state/demoControls';

/** แถบเตือนทุกหน้าเมื่อกำลังใช้เวลาจำลองหรือข้อมูลทดลอง เพื่อไม่ให้เข้าใจผิดว่าเป็นเวลาจริงหรือการจองจริง */
export function DemoNotice() {
  const { simulatedNow } = useDemoState();
  const { sandbox } = useDataSource();
  if (!simulatedNow && !sandbox) return null;

  const simulatedTime = simulatedNow && (
    <strong>
      {formatDateMedium(simulatedNow.date)} {formatTime(simulatedNow.minute)} น.
    </strong>
  );

  return (
    <div className="clock-notice" role="status">
      <div className="clock-notice__inner">
        <Icon name="clock" />
        <p className="clock-notice__text">
          {sandbox && simulatedTime && <>โหมดทดลอง เวลาร้านจำลอง {simulatedTime} ข้อมูลไม่ใช่การจองจริง</>}
          {sandbox && !simulatedTime && 'โหมดทดลอง ใช้ข้อมูลตัวอย่างของเบราว์เซอร์นี้ ไม่ใช่การจองจริงของร้าน'}
          {!sandbox && <>กำลังใช้เวลาร้านจำลอง {simulatedTime} เวลาจำลองไม่เดินเอง</>}
        </p>
        {sandbox ? (
          <Button size="sm" onClick={leaveSandbox}>
            ออกจากโหมดทดลอง
          </Button>
        ) : (
          <Button size="sm" onClick={() => demoControls.update({ simulatedNow: null })}>
            กลับไปใช้เวลาจริง
          </Button>
        )}
      </div>
    </div>
  );
}
