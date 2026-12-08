'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import Submit from './Submit';
import { render, RECIPIENTS } from '@/lib/notifCatalog';

export function Switch({ name, defaultChecked, label }) {
  return (
    <label className="sw-row">
      {label && <span>{label}</span>}
      <span className="sw"><input type="checkbox" role="switch" name={name} defaultChecked={defaultChecked} /><i /></span>
    </label>
  );
}

// עורך התראה: נוסח עם משתנים, ערוצים, נמענים, תצוגה מקדימה חיה וטסט
export default function NotifEditor({ def, init, custom, users, meId, self, close, actions }) {
  const [title, setTitle] = useState(init.title);
  const [body, setBody] = useState(init.body);
  const [res, setRes] = useState(null);
  const test = async (fd) => { fd.set('inline', '1'); setRes(await actions.test(fd)); };
  const last = useRef('title');
  const tRef = useRef(null);
  const bRef = useRef(null);

  const insert = (v) => {
    const el = last.current === 'body' ? bRef.current : tRef.current;
    const set = last.current === 'body' ? setBody : setTitle;
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    const tok = `{${v}}`;
    set(el.value.slice(0, s) + tok + el.value.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + tok.length, s + tok.length); });
  };

  return (
    <form action={custom ? actions.save : actions.save} className="ne">
      <input type="hidden" name="back" value={self} />
      {custom ? <><input type="hidden" name="trigger" value={def.key} />{init.cid && <input type="hidden" name="cid" value={init.cid} />}</> : <input type="hidden" name="key" value={def.key} />}

      <div className="ne-head">
        <span className="ne-ic"><Icon name={def.icon} size={18} /></span>
        <div className="grow"><b>{custom ? (init.cid ? init.name : 'התראה מותאמת חדשה') : def.label}</b><div className="sub">{custom ? def.label : def.when}</div></div>
        <Switch name="enabled" defaultChecked={init.enabled} label="פעיל" />
        <Link href={close} scroll={false} className="icon-btn" aria-label="סגירה"><Icon name="x" size={18} /></Link>
      </div>

      <div className="ne-body">
        {custom && (
          <section className="ne-sec">
            <h4>מתי ולמי</h4>
            <div className="sub" style={{ fontSize: 13, marginBottom: 10 }}><Icon name="alert" size={13} /> {def.info} · נבדק כל בוקר ב-07:00</div>
            <div className="field"><label>שם ההתראה</label><input className="input" name="name" defaultValue={init.name || def.label} maxLength={80} /></div>
            {def.param && <div className="field"><label>{def.param.label}</label><div className="row" style={{ gap: 8 }}><input className="input" type="number" min="0" step="0.5" name="param" defaultValue={init.param ?? def.param.def} style={{ width: 110 }} /><span className="sub">{def.param.unit}</span></div></div>}
            <div className="field"><label>נמענים</label>
              <div className="ne-pills">{Object.entries(RECIPIENTS).map(([k, l]) => (
                <label key={k} className="ne-pill"><input type="checkbox" name="recipients" value={k} defaultChecked={init.recipients.includes(k)} /><span><Icon name="check" size={13} />{l}</span></label>
              ))}</div>
            </div>
          </section>
        )}
        {!custom && (
          <section className="ne-sec ne-meta">
            <div><span className="sub">נשלחת אל</span><b>{def.to}</b></div>
            <div><span className="sub">מתי</span><b>{def.when}</b></div>
          </section>
        )}

        <section className="ne-sec">
          <h4>ערוצים</h4>
          <div className="ne-ch"><span><Icon name="bell" size={15} /> פעמון במערכת</span><span className="sub">תמיד</span></div>
          <div className="ne-ch"><span><Icon name="send" size={15} /> מייל</span><Switch name="email" defaultChecked={init.email} /></div>
        </section>

        <section className="ne-sec">
          <h4>נוסח</h4>
          <div className="field"><label>כותרת</label>
            <input ref={tRef} className="input" name="title" value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} onFocus={() => { last.current = 'title'; }} /></div>
          <div className="field"><label>תוכן</label>
            <textarea ref={bRef} className="input" name="body" rows={3} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} onFocus={() => { last.current = 'body'; }} /></div>
          <div className="ne-vars"><span className="sub">הוספת משתנה:</span>{Object.keys(def.vars).map((v) => <button type="button" key={v} className="ne-var" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(v)}>{v}</button>)}</div>
        </section>

        <section className="ne-sec">
          <h4>תצוגה מקדימה</h4>
          <div className="ne-prev">
            <span className="ne-ic"><Icon name="bell" size={16} /></span>
            <div className="grow"><b>{render(title, def.vars) || '—'}</b>{render(body, def.vars) && <div className="sub" style={{ whiteSpace: 'pre-line' }}>{render(body, def.vars)}</div>}<div className="sub" style={{ fontSize: 11.5, marginTop: 4 }}>עכשיו</div></div>
          </div>
        </section>

        <section className="ne-sec">
          <h4>שליחת טסט</h4>
          <div className="row ne-test">
            <select className="input" name="to" defaultValue={meId} aria-label="שליחת טסט אל">{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select>
            <Submit className="btn" formAction={test}><Icon name="send" size={14} />שליחת טסט</Submit>
          </div>
          {res ? <div className={`ne-res ${res.err ? 'bad' : ''}`} role="status"><Icon name={res.err ? 'alert' : 'check'} size={14} />{res.err || res.msg}</div>
            : <div className="sub" style={{ fontSize: 12, marginTop: 6 }}>נשלח עם נתוני דוגמה ובנוסח שבטופס, גם לפני שמירה.</div>}
        </section>
      </div>

      <div className="ne-foot">
        <Submit>{custom && !init.cid ? 'יצירת ההתראה' : 'שמירה'}</Submit>
        {custom && init.cid && <Submit className="btn" formAction={actions.run} confirm="לשלוח עכשיו לפי הנתונים האמיתיים?">הרצה עכשיו</Submit>}
        <span className="grow" />
        {!custom && init.customized && <Submit className="btn btn-ghost" formAction={actions.reset} confirm="להחזיר את הנוסח וההגדרות לברירת המחדל?">שחזור ברירת מחדל</Submit>}
        {custom && init.cid && <Submit className="icon-btn ne-del" formAction={actions.del} confirm="למחוק את ההתראה?" title="מחיקה"><Icon name="trash" size={16} /></Submit>}
      </div>
    </form>
  );
}
