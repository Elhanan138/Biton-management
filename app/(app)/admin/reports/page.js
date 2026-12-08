import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { SOURCES, PRESETS, resolveRange, applyFilters, aggregate, metricOptions, fmtMetric } from '@/lib/bi';
import { saveReportAction, deleteReportAction } from '@/app/actions/reports';
import { fmtPlainDate, fmtHours } from '@/lib/util';
import { SearchBox, ParamSelect } from '@/components/Filters';
import { HBars, TimeChart, Pie } from '@/components/BiCharts';
import SubNav from '@/components/SubNav';
import SheetClose from '@/components/SheetClose';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import Payroll from './Payroll';

// דוחות ו-BI (בהשראת הדוחות של Blossom PM): מקורות נתונים, טווח, סינון, קיבוץ, מדד, תרשים וטבלה
export default async function ReportsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const avail = Object.entries(SOURCES).filter(([, s]) => !s.pm || me.is_superadmin);
  const items = [{ href: '/admin/reports', label: 'סקירה', icon: 'chart' }, { href: '/admin/reports?src=payroll', label: 'שכר ושעות נוספות', icon: 'wallet' },
    ...avail.map(([k, s]) => ({ href: `/admin/reports?src=${k}`, label: s.label, icon: s.icon }))];
  const curHref = sp.src ? `/admin/reports?src=${sp.src}` : '/admin/reports';
  const tabs = <div style={{ marginBottom: 14 }}><SubNav items={items} active={curHref} label="מקורות דוחות" /></div>;

  if (sp.src === 'payroll') return <Payroll sp={sp} tabs={tabs} />;
  const src = SOURCES[sp.src];
  if (!src || (src.pm && !me.is_superadmin)) {
    const saved = await q(`select id, name, query, created_at from saved_reports where user_id = $1 order by created_at desc`, [me.id]);
    // החודש עד היום מול אותה תקופה בחודש הקודם
    const [k] = await q(`with b as (
        select date_trunc('month', now() at time zone 'Asia/Jerusalem') as m0, now() at time zone 'Asia/Jerusalem' as n0),
      r as (select (m0 at time zone 'Asia/Jerusalem') as a1, now() as b1,
                   ((m0 - interval '1 month') at time zone 'Asia/Jerusalem') as a0,
                   (least(m0 - interval '1 month' + (n0 - m0), m0) at time zone 'Asia/Jerusalem') as b0 from b)
      select
        (select coalesce(sum(extract(epoch from (coalesce(clock_out, now()) - clock_in))) / 3600, 0)::float from shifts, r where clock_in >= a1 and clock_in < b1) as h1,
        (select coalesce(sum(extract(epoch from (clock_out - clock_in))) / 3600, 0)::float from shifts, r where clock_in >= a0 and clock_in < b0 and clock_out is not null) as h0,
        (select count(distinct user_id)::int from shifts, r where clock_in >= a1 and clock_in < b1) as p1,
        (select count(distinct user_id)::int from shifts, r where clock_in >= a0 and clock_in < b0) as p0,
        (select count(*)::int from tasks, r where completed_at >= a1 and completed_at < b1) as d1,
        (select count(*)::int from tasks, r where completed_at >= a0 and completed_at < b0) as d0,
        (select count(*)::int from tasks, r where created_at >= a1 and created_at < b1) as c1,
        (select count(*)::int from tasks, r where created_at >= a0 and created_at < b0) as c0,
        (select count(*)::int from correction_requests, r where created_at >= a1 and created_at < b1) as q1,
        (select count(*)::int from correction_requests, r where created_at >= a0 and created_at < b0) as q0,
        (select count(*)::int from correction_requests where status = 'pending') as qp`);
    const kpis = [
      { l: 'שעות עבודה', v: k.h1, p: k.h0, f: (x) => fmtHours(x), href: '/admin/reports?src=payroll' },
      { l: 'עובדים שדיווחו', v: k.p1, p: k.p0, f: String },
      { l: 'משימות שהושלמו', v: k.d1, p: k.d0, f: String, href: '/admin/reports?src=tasks' },
      { l: 'משימות חדשות', v: k.c1, p: k.c0, f: String, href: '/admin/reports?src=tasks' },
      { l: 'בקשות תיקון', v: k.q1, p: k.q0, f: String, href: '/requests', note: k.qp ? `${k.qp} ממתינות` : null, lowerIsBetter: true },
    ];
    const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
    const big = kpis.filter((x) => pct(x.v, x.p) != null).sort((a, b) => Math.abs(pct(b.v, b.p)) - Math.abs(pct(a.v, a.p)))[0];
    const insight = big && Math.abs(pct(big.v, big.p)) >= 5
      ? `${big.l}: ${pct(big.v, big.p) > 0 ? 'עלייה' : 'ירידה'} של ${Math.abs(pct(big.v, big.p))}% לעומת אותה תקופה בחודש שעבר (${big.f(big.v)} מול ${big.f(big.p)}).`
      : 'הנתונים החודש דומים לאותה תקופה בחודש שעבר.';
    return (
      <>
        <div className="page-head"><div><h1>דוחות ו-BI</h1><div className="sub">בחרו מקור נתונים — סננו, קבצו, הציגו בתרשים וייצאו</div></div></div>
        {tabs}
        <div className="kpi-row">
          {kpis.map((x) => {
            const d = pct(x.v, x.p);
            const good = d == null || d === 0 ? null : (d > 0) !== !!x.lowerIsBetter;
            const Tag = x.href ? Link : 'div';
            return (
              <Tag key={x.l} href={x.href} className="kpi kpi-t" style={{ color: 'inherit' }}>
                <div className="l">{x.l} · החודש</div>
                <div className="v">{x.f(x.v)}</div>
                <div className="sub" style={{ fontSize: 12.5 }}>
                  {d == null ? 'אין נתון להשוואה' : <span className={good == null ? '' : good ? 'up' : 'down'}>{d > 0 ? '▲' : d < 0 ? '▼' : '='} {Math.abs(d)}%</span>}
                  {d != null && ' מול החודש שעבר'}{x.note && <> · <b style={{ color: 'var(--warning)' }}>{x.note}</b></>}
                </div>
              </Tag>
            );
          })}
        </div>
        <div className="insight"><Icon name="chart" size={18} /><span><b>תובנה: </b>{insight}</span></div>
        <div className="bi-sources">
          <Link href="/admin/reports?src=payroll" className="card bi-src"><span className="bi-src-ic"><Icon name="wallet" size={20} /></span><b>שכר ושעות נוספות</b><span className="sub">דוח חודשי לשכר, נעילת חודש, PDF ו-Excel לרו״ח</span></Link>
          {avail.map(([k, s]) => <Link key={k} href={`/admin/reports?src=${k}`} className="card bi-src"><span className="bi-src-ic"><Icon name={s.icon} size={20} /></span><b>{s.label}</b><span className="sub">{s.desc}</span></Link>)}
        </div>
        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-title"><h3>הדוחות השמורים שלי</h3></div>
          {saved.length === 0 ? <div className="empty" style={{ padding: 12 }}>עדיין אין דוחות שמורים · בכל דוח אפשר ללחוץ "שמירת דוח"</div> : saved.map((r) => (
            <div key={r.id} className="list-row">
              <Link href={`/admin/reports?${r.query}`} className="row" style={{ gap: 8, flex: 1 }}><Icon name={SOURCES[new URLSearchParams(r.query).get('src')]?.icon || 'chart'} size={16} /><b style={{ fontWeight: 500 }}>{r.name}</b><span className="sub" style={{ fontSize: 12.5 }}>· {SOURCES[new URLSearchParams(r.query).get('src')]?.label}</span></Link>
              <form action={deleteReportAction}><input type="hidden" name="id" value={r.id} /><Submit className="icon-btn" confirm="למחוק את הדוח השמור?" title="מחיקה"><Icon name="trash" size={14} /></Submit></form>
            </div>
          ))}
        </div>
      </>
    );
  }

  // ---- דוח BI ----
  const range = resolveRange(sp);
  const all = await src.load(range.from, range.to);
  const rows = applyFilters(all, src, sp);
  const F = src.fields;
  const groupable = Object.entries(F).filter(([, f]) => f.type === 'cat' || f.type === 'date');
  const g = F[sp.g] && ['cat', 'date'].includes(F[sp.g].type) ? sp.g : src.group;
  const isDate = F[g].type === 'date';
  const gr = ['day', 'week', 'month'].includes(sp.gr) ? sp.gr : 'day';
  const mOpts = metricOptions(src);
  const metric = mOpts.some(([k]) => k === sp.m) ? sp.m : src.metric;
  const chart = isDate ? (sp.chart === 'line' ? 'line' : 'bar') : (sp.chart === 'pie' ? 'pie' : 'bar');
  const view = sp.view === 'table' ? 'table' : 'chart';
  const fmt = (v) => fmtMetric(src, metric, v);
  let agg = aggregate(rows, src, g, metric, gr);
  if (!isDate && chart === 'bar' && agg.length > 15 && !F[g].order) {
    const rest = agg.slice(14); agg = [...agg.slice(0, 14), { key: 'אחר', value: metric.startsWith('avg') ? rest.reduce((a, d) => a + d.value * d.n, 0) / rest.reduce((a, d) => a + d.n, 0) : rest.reduce((a, d) => a + d.value, 0), n: rest.reduce((a, d) => a + d.n, 0) }];
  }
  const total = metric.startsWith('avg') ? null : aggregate(rows, src, g, metric, gr).reduce((a, d) => a + d.value, 0);

  const params = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && !['msg', 'err'].includes(k)));
  const qs = (o) => { const p = new URLSearchParams(params); for (const [k, v] of Object.entries(o)) (v ? p.set(k, v) : p.delete(k)); return `/admin/reports?${p}`; };
  const catFields = Object.entries(F).filter(([, f]) => f.type === 'cat');
  const distinct = (k) => [...new Set(all.map((r) => String(r[k] ?? '')))].sort((a, b) => (F[k].order ? (F[k].order.indexOf(a) + 1 || 999) - (F[k].order.indexOf(b) + 1 || 999) : a.localeCompare(b, 'he')));
  const active = catFields.filter(([k]) => sp[`f_${k}`]);
  const sortK = F[sp.sort] ? sp.sort : null, dir = sp.dir === 'asc' ? 1 : -1;
  const tableRows = sortK ? [...rows].sort((a, b) => (typeof a[sortK] === 'number' || typeof b[sortK] === 'number' ? ((a[sortK] ?? -1e9) - (b[sortK] ?? -1e9)) : String(a[sortK] ?? '').localeCompare(String(b[sortK] ?? ''), 'he')) * dir) : rows;
  const cellFmt = (k, v) => (v == null ? '—' : F[k].type === 'date' ? fmtPlainDate(v) : F[k].type === 'num' ? (F[k].unit === 'h' ? fmtMetric(src, `sum:${k}`, v) : F[k].unit === '₪' ? `₪${Number(v).toLocaleString('he-IL')}` : Number(v).toLocaleString('he-IL')) : v);

  return (
    <>
      <div className="page-head">
        <div><h1>{src.label}</h1><div className="sub">{src.dated ? `${src.dateLabel || 'תאריך'}: ${fmtPlainDate(range.from)} – ${fmtPlainDate(range.to)} · ` : ''}{rows.length} רשומות{rows.length !== all.length ? ` (מתוך ${all.length})` : ''}</div></div>
        <div className="row" style={{ gap: 6 }}>
          <a className="btn" href={`/api/reports/csv?${params}`}><Icon name="download" size={15} />ייצוא CSV</a>
          <details className="hd-pop">
            <summary className="btn btn-primary"><Icon name="plus" size={15} />שמירת דוח</summary>
            <form action={saveReportAction} className="hd-pop-body stack" style={{ gap: 8 }}>
              <div className="sheet-title-row"><b>שמירת דוח</b><SheetClose label="✕" className="icon-btn sheet-x" /></div>
              <input type="hidden" name="query" value={params.toString()} />
              <input className="input" name="name" required placeholder="שם הדוח, למשל: שעות לפי מחלקה" />
              <span className="sub" style={{ fontSize: 12.5 }}>נשמרים המקור, הטווח, הסינונים, הקיבוץ והתרשים</span>
              <Submit>שמירה</Submit>
            </form>
          </details>
        </div>
      </div>
      {tabs}

      <div className="bi-bar">
        {src.dated && (
          <>
            <nav className="tabs" aria-label="טווח">{PRESETS.map(([k, l]) => <Link key={k} href={qs({ range: k, from: '', to: '' })} className={range.preset === k ? 'on' : ''} scroll={false}>{l}</Link>)}</nav>
            <form className="row bi-range" action="/admin/reports">
              {[...params].filter(([k]) => !['range', 'from', 'to'].includes(k)).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <input className="input" type="date" name="from" defaultValue={range.from} aria-label="מתאריך" />
              <span className="sub">–</span>
              <input className="input" type="date" name="to" defaultValue={range.to} aria-label="עד תאריך" />
              <button className="btn btn-sm">החל</button>
            </form>
          </>
        )}
      </div>

      <div className="kpis" style={{ marginBottom: 14 }}>
        {src.kpis(rows).map(([l, v]) => <div key={l} className="kpi"><div className="l">{l}</div><div className="v">{v}</div></div>)}
      </div>

      <div className="filter-bar">
        <SearchBox placeholder="חיפוש בכל השדות…" />
        <details className="hd-pop">
          <summary className={`btn btn-sm ${active.length ? 'btn-on' : ''}`}><Icon name="filter" size={14} />סינון{active.length > 0 && ` · ${active.length}`}</summary>
          <div className="hd-pop-body stack" style={{ gap: 10 }}>
            <div className="sheet-title-row"><b>סינון</b><SheetClose label="✕" className="icon-btn sheet-x" /></div>
            {catFields.map(([k, f]) => <ParamSelect key={k} name={`f_${k}`} label={f.label} value={sp[`f_${k}`] || ''} options={[['', 'הכל'], ...distinct(k).map((v) => [v, v])]} />)}
            <div className="spread"><span className="sub" style={{ fontSize: 12.5 }}>{rows.length} תוצאות</span>{active.length > 0 && <Link href={qs(Object.fromEntries(active.map(([k]) => [`f_${k}`, ''])))} className="sub" style={{ color: 'var(--primary)', fontSize: 13 }}>נקה הכל</Link>}</div>
            <span className="sheet-done"><SheetClose label="הצגת תוצאות" /></span>
          </div>
        </details>
        <details className="hd-pop">
          <summary className="btn btn-sm"><Icon name="settings" size={14} />תצוגה</summary>
          <div className="hd-pop-body stack" style={{ gap: 10 }}>
            <div className="sheet-title-row"><b>אפשרויות תצוגה</b><SheetClose label="✕" className="icon-btn sheet-x" /></div>
            <ParamSelect name="g" label="קיבוץ לפי" value={g} options={groupable.map(([k, f]) => [k, f.label])} />
            {isDate && <ParamSelect name="gr" label="רזולוציה" value={gr} options={[['day', 'יום'], ['week', 'שבוע'], ['month', 'חודש']]} />}
            <ParamSelect name="m" label="מדד" value={metric} options={mOpts} />
            <ParamSelect name="chart" label="סוג תרשים" value={chart} options={isDate ? [['bar', 'עמודות'], ['line', 'קו']] : [['bar', 'עמודות'], ['pie', 'עוגה']]} />
            <span className="sheet-done"><SheetClose label="סיום" /></span>
          </div>
        </details>
        <span className="sub bi-desc">{mOpts.find(([k]) => k === metric)[1]} · לפי {F[g].label}{isDate ? ` (${{ day: 'יום', week: 'שבוע', month: 'חודש' }[gr]})` : ''}</span>
        <span style={{ flex: 1 }} />
        <nav className="tabs" aria-label="תצוגה">
          <Link href={qs({ view: '' })} className={view === 'chart' ? 'on' : ''} scroll={false}><Icon name="chart" size={14} />פילוח</Link>
          <Link href={qs({ view: 'table' })} className={view === 'table' ? 'on' : ''} scroll={false}><Icon name="list" size={14} />טבלה</Link>
        </nav>
      </div>
      {active.length > 0 && (
        <div className="active-chips">
          {active.map(([k, f]) => <Link key={k} href={qs({ [`f_${k}`]: '' })} className="achip">{f.label}: {sp[`f_${k}`]}<Icon name="x" size={11} /></Link>)}
          <Link href={qs(Object.fromEntries(active.map(([k]) => [`f_${k}`, ''])))} className="sub" style={{ color: 'var(--primary)', fontSize: 12.5 }}>נקה הכל</Link>
        </div>
      )}

      {rows.length === 0 ? <div className="card empty">אין נתונים להצגה בסינון הנוכחי</div> : view === 'chart' ? (
        <div className="bi-grid">
          <div className="card">
            <div className="card-title"><h3>{mOpts.find(([k]) => k === metric)[1]} לפי {F[g].label}</h3></div>
            {isDate ? <TimeChart data={agg} fmt={fmt} line={chart === 'line'} /> : chart === 'pie' ? <Pie data={agg} fmt={fmt} /> : <HBars data={agg} fmt={fmt} />}
          </div>
          <div className="card">
            <div className="card-title"><h3>טבלת פילוח</h3><span className="chip">{agg.length}</span></div>
            <div className="table-wrap" style={{ maxHeight: 420 }}>
              <table className="table">
                <thead><tr><th>{F[g].label}</th><th>{mOpts.find(([k]) => k === metric)[1]}</th>{total != null && <th>%</th>}<th>רשומות</th></tr></thead>
                <tbody>{agg.map((d) => (
                  <tr key={d.key}><td>{!isDate && d.key !== 'אחר' && catFields.some(([k]) => k === g) ? <Link href={qs({ [`f_${g}`]: d.key })} style={{ color: 'var(--primary)' }} title="סינון לפי הערך">{d.key}</Link> : isDate ? fmtPlainDate(d.key.length === 7 ? d.key + '-01' : d.key) : d.key}</td>
                    <td style={{ fontWeight: 500 }}>{fmt(d.value)}</td>{total != null && <td className="sub">{total ? Math.round((d.value / total) * 100) : 0}%</td>}<td className="sub">{d.n}</td></tr>))}</tbody>
                {total != null && <tfoot><tr><th>סה״כ</th><th>{fmt(total)}</th><th>100%</th><th>{rows.length}</th></tr></tfoot>}
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap" style={{ maxHeight: 620 }}>
            <table className="table bi-table">
              <thead><tr>{Object.entries(F).map(([k, f]) => <th key={k}><Link href={qs({ sort: k, dir: sortK === k && dir === -1 ? 'asc' : '' })} scroll={false}>{f.label}{sortK === k ? (dir === -1 ? ' ↓' : ' ↑') : ''}</Link></th>)}</tr></thead>
              <tbody>{tableRows.slice(0, 500).map((r, i) => <tr key={i}>{Object.keys(F).map((k) => <td key={k}>{cellFmt(k, r[k])}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {rows.length > 500 && <p className="sub" style={{ margin: '8px 4px 0', fontSize: 12.5 }}>מוצגות 500 שורות ראשונות — הייצוא ל-CSV כולל את כל {rows.length} הרשומות</p>}
        </div>
      )}
    </>
  );
}
