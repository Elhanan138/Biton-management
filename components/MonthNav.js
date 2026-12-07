import Link from 'next/link';
import Icon from './Icon';
import { shiftMonth, monthLabel } from '@/lib/util';

export default function MonthNav({ month, base, extra = '' }) {
  const href = (m) => `${base}?month=${m}${extra}`;
  return (
    <div className="row" style={{ gap: 4 }}>
      <Link className="icon-btn" href={href(shiftMonth(month, -1))} aria-label="חודש קודם"><Icon name="arrowR" /></Link>
      <span className="head" style={{ minWidth: 110, textAlign: 'center' }}>{monthLabel(month)}</span>
      <Link className="icon-btn" href={href(shiftMonth(month, 1))} aria-label="חודש הבא"><Icon name="arrowL" /></Link>
    </div>
  );
}
