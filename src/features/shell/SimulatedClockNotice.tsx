import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { formatDateMedium, formatTime } from '../../domain/time';
import { demoControls, useDemoState } from '../../state/demoControls';

/** แถบเตือนทุกหน้าเมื่อระบบกำลังใช้เวลาจำลอง เพื่อไม่ให้เข้าใจผิดว่าเป็นเวลาจริง */
export function SimulatedClockNotice() {
  const { simulatedNow } = useDemoState();
  if (!simulatedNow) return null;

  return (
    <div className="clock-notice" role="status">
      <div className="clock-notice__inner">
        <Icon name="clock" />
        <p className="clock-notice__text">
          กำลังใช้เวลาร้านจำลอง{' '}
          <strong>
            {formatDateMedium(simulatedNow.date)} {formatTime(simulatedNow.minute)} น.
          </strong>{' '}
          เวลาจำลองไม่เดินเอง
        </p>
        <Button size="sm" onClick={() => demoControls.update({ simulatedNow: null })}>
          กลับไปใช้เวลาจริง
        </Button>
      </div>
    </div>
  );
}
