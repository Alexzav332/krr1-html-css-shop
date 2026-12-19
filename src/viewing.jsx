// 10. Запись на просмотр: выбор дня и времени, занятые слоты, заявка уходит менеджеру, файл для календаря
import { useMemo, useState } from 'react';
import { api, appStore, useStore, ls, toast, bumpRequests } from './store.js';
import { PhoneInput, EMAIL_RE, PHONE_RE } from './forms.jsx';

const SLOTS = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// ближайшие рабочие дни (показы по будням)
function workingDays(n) {
  const out = [], d = new Date(); d.setHours(0, 0, 0, 0);
  while (out.length < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) out.push(new Date(d)); }
  return out;
}
// «занятость» менеджера для демонстрации: детерминированная, чтобы слоты не мигали при перерисовке
const hash01 = str => { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };
const demoBusy = (pid, date, time) => hash01(pid + date + time) < 0.3;

function downloadIcs(p, date, time) {
  const start = date.replaceAll('-', '') + 'T' + time.replace(':', '') + '00';
  const endH = pad(Number(time.slice(0, 2)) + 1) + time.slice(3);
  const end = date.replaceAll('-', '') + 'T' + endH.replace(':', '') + '00';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kvadrat//RU', 'BEGIN:VEVENT', 'UID:' + Date.now() + '@kvadrat',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''), 'DTSTART:' + start, 'DTEND:' + end,
    'SUMMARY:Просмотр: ' + p.title, 'LOCATION:' + p.district + ', ' + p.address, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = 'prosmotr.ics'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Viewing({ p }) {
  const user = useStore(appStore, s => s.user);
  const days = useMemo(() => workingDays(10), []);
  const [bookings, setBookings] = useState(() => ls.get('kv-viewings', []));
  const [day, setDay] = useState(isoDate(days[0]));
  const [time, setTime] = useState('');
  const [v, setV] = useState({ name: '', email: '', phone: '', consent: false });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const name = v.name || (user ? user.name : ''), email = v.email || (user ? user.email : '');
  const taken = t => demoBusy(p.id, day, t) || bookings.some(b => b.date === day && b.time === t);
  const free = SLOTS.filter(t => !taken(t)).length;
  const set = (k, val) => setV(s => ({ ...s, [k]: val }));

  const submit = async e => {
    e.preventDefault();
    const found = {};
    if (!time) found.time = 'Выберите время просмотра';
    if (name.trim().length < 2) found.name = 'Введите имя';
    if (!EMAIL_RE.test(email.trim())) found.email = 'Введите корректный e-mail';
    if (!PHONE_RE.test(v.phone.trim())) found.phone = 'Введите полный номер: +7 900 000 00 00';
    if (!v.consent) found.consent = 'Нужно согласие на обработку данных';
    setErr(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.addRequest({ name: name.trim(), email: email.trim(), phone: v.phone.trim(), date: day, topic: 'Просмотр объекта', property: p.id,
        comment: `Запись на просмотр: ${day} в ${time}`, consent: true });
      const next = bookings.concat({ pid: p.id, date: day, time });
      ls.set('kv-viewings', next); setBookings(next);
      setDone({ day, time }); bumpRequests();
      toast('Вы записаны на просмотр: ' + new Date(day + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) + ' в ' + time + '.');
    } catch (ex) { setErr({ form: ex.message || 'Не удалось отправить запись.' }); }
    finally { setBusy(false); }
  };

  if (done) {
    return (
      <section className="panel viewing" id="viewing" aria-labelledby="view-title">
        <h2 id="view-title">Вы записаны на просмотр</h2>
        <p role="status">{`${new Date(done.day + 'T00:00:00').toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}, ${done.time}. Менеджер подтвердит запись по телефону.`}</p>
        <div className="btn-row">
          <button className="btn" type="button" onClick={() => downloadIcs(p, done.day, done.time)}>Добавить в календарь</button>
          <button className="btn btn-outline" type="button" onClick={() => { setDone(null); setTime(''); }}>Записаться на другое время</button>
        </div>
      </section>
    );
  }
  return (
    <section className="panel viewing" id="viewing" aria-labelledby="view-title">
      <h2 id="view-title">Запись на просмотр</h2>
      <p className="muted">Показы по будням с 10:00 до 18:00. Серые слоты уже заняты.</p>
      <form noValidate onSubmit={submit}>
        <div className="view-days" role="group" aria-label="Выберите день">
          {days.map(d => {
            const k = isoDate(d);
            return (
              <button key={k} type="button" className={'view-day' + (k === day ? ' is-on' : '')} aria-pressed={k === day}
                onClick={() => { setDay(k); setTime(''); }}>
                <span>{d.toLocaleDateString('ru-RU', { weekday: 'short' })}</span>
                <strong>{d.getDate()}</strong>
                <small>{d.toLocaleDateString('ru-RU', { month: 'short' })}</small>
              </button>
            );
          })}
        </div>
        <p className="hint" role="status">{free ? `Свободных слотов в этот день: ${free}` : 'На этот день всё занято, выберите другой.'}</p>
        <div className="view-slots" role="group" aria-label="Выберите время">
          {SLOTS.map(t => (
            <button key={t} type="button" className={'view-slot' + (t === time ? ' is-on' : '')} aria-pressed={t === time}
              disabled={taken(t)} onClick={() => setTime(t)}>{t}</button>
          ))}
        </div>
        <span className="field-error" role="alert">{err.time || ''}</span>
        <div className="form-grid">
          <div className="field"><label htmlFor="vw-name">Имя</label>
            <input id="vw-name" autoComplete="name" value={name} onChange={e => set('name', e.target.value)} aria-invalid={err.name ? true : undefined} />
            <span className="field-error">{err.name || ''}</span></div>
          <div className="field"><label htmlFor="vw-email">E-mail</label>
            <input id="vw-email" type="email" autoComplete="email" value={email} onChange={e => set('email', e.target.value)} aria-invalid={err.email ? true : undefined} />
            <span className="field-error">{err.email || ''}</span></div>
          <div className="field"><label htmlFor="vw-phone">Телефон</label>
            <PhoneInput id="vw-phone" value={v.phone} onChange={val => set('phone', val)} aria-invalid={err.phone ? true : undefined} />
            <span className="field-error">{err.phone || ''}</span></div>
        </div>
        <div className="check">
          <input type="checkbox" id="vw-consent" checked={v.consent} onChange={e => set('consent', e.target.checked)} />
          <label htmlFor="vw-consent">Я согласен на обработку персональных данных</label>
        </div>
        <span className="field-error">{err.consent || ''}</span>
        <div className="btn-row"><button className="btn" type="submit" disabled={busy}>Записаться на просмотр</button></div>
        <div className={'form-status' + (err.form ? ' err' : '')} role="status" aria-live="polite">{err.form || ''}</div>
      </form>
    </section>
  );
}
