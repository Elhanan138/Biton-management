import { clockInAction, clockOutAction } from '@/app/actions/attendance';
import { fmtTime } from '@/lib/util';
import LiveTimer from './LiveTimer';
import Submit from './Submit';
import Icon from './Icon';

export default function ClockCard({ open, todayClosedHours, backTo = '/' }) {
  return (
    <div className="card clock-card">
      <div>
        <div className="sub row" style={{ gap: 6 }}>
          {open ? <><span className="dot" /> במשמרת מ-{fmtTime(open.clock_in)}</> : 'לא במשמרת'}
        </div>
        <LiveTimer className="clock-time" since={open?.clock_in} baseHours={todayClosedHours} />
        <div className="sub" style={{ fontSize: 12.5 }}>סה״כ היום</div>
      </div>
      <form action={open ? clockOutAction : clockInAction}>
        <input type="hidden" name="back" value={backTo} />
        <Submit className={`btn btn-lg ${open ? '' : 'btn-primary'}`}>
          <Icon name={open ? 'logout' : 'login'} />{open ? 'יציאה' : 'כניסה'}
        </Submit>
      </form>
    </div>
  );
}
