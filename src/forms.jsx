// 7. Форма заявки: маска телефона, валидация, окно <dialog>
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as D from './data.js';
import { api, appStore, dialogStore, useStore, closeRequestDialog, bumpRequests } from './store.js';

const TOPICS = ['Покупка', 'Продажа', 'Ипотека', 'Просмотр объекта', 'Консультация'];
export const PHONE_RE = /^\+?[78][\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* Маска телефона: 71234567890 / 81234567890 / 1234567890 -> +7 123 456 78 90 */
const phoneDigits = v => {
  let d = v.replace(/\D/g, ''); if (!d) return '';
  if (d[0] === '8') d = '7' + d.slice(1); else if (d[0] !== '7') d = '7' + d;
  return d.slice(0, 11);
};
const phoneFormat = d => {
  let out = d ? '+7' : '';
  if (d.length > 1) out += ' ' + d.slice(1, 4);
  if (d.length > 4) out += ' ' + d.slice(4, 7);
  if (d.length > 7) out += ' ' + d.slice(7, 9);
  if (d.length > 9) out += ' ' + d.slice(9, 11);
  return out;
};

export function PhoneInput({ value, onChange, ...rest }) {
  const ref = useRef(null);
  const caret = useRef(null);       // куда вернуть курсор после перерисовки
  useLayoutEffect(() => {
    if (caret.current != null && ref.current) { ref.current.setSelectionRange(caret.current, caret.current); caret.current = null; }
  });
  const onKeyDown = e => {
    // Backspace через пробел: перескакиваем разделитель, чтобы удалялась цифра
    const el = e.currentTarget;
    if (e.key !== 'Backspace' || el.selectionStart !== el.selectionEnd) return;
    let pos = el.selectionStart;
    while (pos > 0 && /\D/.test(el.value[pos - 1])) pos--;
    if (pos !== el.selectionStart) el.setSelectionRange(pos, pos);
  };
  const handle = e => {
    const el = e.target, raw = el.value, pos = el.selectionStart, atEnd = pos >= raw.length;
    const before = raw.slice(0, pos).replace(/\D/g, '').length;
    const d = phoneDigits(raw), prefixAdded = /\d/.test(raw) && !/^\D*[78]/.test(raw) ? 1 : 0;
    const formatted = phoneFormat(d);
    if (!atEnd) {
      let k = Math.min(before + prefixAdded, d.length), p = 0;
      for (; p < formatted.length && k > 0; p++) if (/\d/.test(formatted[p])) k--;
      caret.current = p;
    }
    onChange(formatted);
  };
  return <input ref={ref} type="tel" autoComplete="tel" inputMode="tel" maxLength={18} placeholder="+7 900 000 00 00"
    value={value} onChange={handle} onKeyDown={onKeyDown} {...rest} />;
}

function Field({ id, label, error, hint, full, children }) {
  return (
    <div className={'field' + (full ? ' full' : '')}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span className="hint" id={id + '-hint'}>{hint}</span>}
      <span className="field-error" id={id + '-err'}>{error || ''}</span>
    </div>
  );
}
const aria = (id, errors, key, hint) => ({
  id, name: key, 'aria-describedby': (hint ? id + '-hint ' : '') + id + '-err',
  'aria-invalid': errors[key] === undefined ? undefined : true
});

const RULES = {
  name: v => v.trim().length >= 2 || 'Введите имя (минимум 2 символа)',
  email: v => EMAIL_RE.test(v.trim()) || 'Введите корректный e-mail',
  phone: v => PHONE_RE.test(v.trim()) || 'Введите полный номер: +7 900 000 00 00',
  topic: v => !!v || 'Выберите тему заявки',
  consent: v => v === true || 'Нужно согласие на обработку данных'
};

export function RequestForm({ prefix = 'ord-', topic = '', property = '', comment = '' }) {
  const user = useStore(appStore, s => s.user);
  const [v, setV] = useState({ name: '', email: '', phone: '', date: '', topic, property, comment, consent: false });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  const properties = D.PROPERTIES;

  // если пользователь вошёл — подставляем его имя и e-mail в пустые поля
  useEffect(() => {
    if (user) setV(s => ({ ...s, name: s.name || user.name, email: s.email || user.email }));
  }, [user]);

  const set = (key, value) => setV(s => ({ ...s, [key]: value }));
  const check = key => {
    const rule = RULES[key]; if (!rule) return true;
    const res = rule(v[key]);
    setErrors(e => { const n = { ...e }; if (res === true) delete n[key]; else n[key] = res; return n; });
    return res === true;
  };
  const text = key => ({ value: v[key], onChange: e => set(key, e.target.value), onBlur: () => check(key) });
  const today = new Date().toISOString().slice(0, 10);

  const submit = async e => {
    e.preventDefault();
    setStatus({ kind: '', text: '' });
    const found = {};
    Object.keys(RULES).forEach(k => { const r = RULES[k](v[k]); if (r !== true) found[k] = r; });
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(prefix + first)?.focus();
      setStatus({ kind: 'err', text: 'Проверьте поля формы: есть ошибки.' });
      return;
    }
    setBusy(true);
    try {
      await api.addRequest({ ...v, consent: true });
      setStatus({ kind: 'ok', text: 'Спасибо! Заявка отправлена, менеджер свяжется с вами.' });
      setV(s => ({ name: user ? user.name : '', email: user ? user.email : '', phone: '', date: '', topic: '', property: '', comment: '', consent: false }));
      setErrors({});
      bumpRequests();
    } catch (err) {
      setStatus({ kind: 'err', text: err.message || 'Не удалось отправить заявку.' });
    } finally { setBusy(false); }
  };

  return (
    <form noValidate aria-label="Заявка на консультацию" onSubmit={submit}>
      <div className="form-grid">
        <Field id={prefix + 'name'} label="Имя" error={errors.name}>
          <input type="text" autoComplete="name" required {...aria(prefix + 'name', errors, 'name')} {...text('name')} />
        </Field>
        <Field id={prefix + 'email'} label="E-mail" error={errors.email}>
          <input type="email" autoComplete="email" required {...aria(prefix + 'email', errors, 'email')} {...text('email')} />
        </Field>
        <Field id={prefix + 'phone'} label="Телефон" error={errors.phone} hint="Вводите только цифры — формат подставится сам">
          <PhoneInput required {...aria(prefix + 'phone', errors, 'phone', true)} value={v.phone}
            onChange={val => set('phone', val)} onBlur={() => check('phone')} />
        </Field>
        <Field id={prefix + 'date'} label="Удобная дата связи">
          <input type="date" min={today} {...aria(prefix + 'date', errors, 'date')} value={v.date} onChange={e => set('date', e.target.value)} />
        </Field>
        <Field id={prefix + 'topic'} label="Тема заявки" error={errors.topic}>
          <select required {...aria(prefix + 'topic', errors, 'topic')} {...text('topic')}>
            <option value="">Выберите тему</option>
            {TOPICS.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <Field id={prefix + 'property'} label="Объект (по желанию)">
          <select {...aria(prefix + 'property', errors, 'property')} value={v.property} onChange={e => set('property', e.target.value)}>
            <option value="">Не выбран</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </Field>
        <Field id={prefix + 'comment'} label="Комментарий" full>
          <textarea maxLength={500} {...aria(prefix + 'comment', errors, 'comment')} value={v.comment} onChange={e => set('comment', e.target.value)} />
        </Field>
      </div>
      <div className="check">
        <input type="checkbox" required id={prefix + 'consent'} name="consent" aria-describedby={prefix + 'consent-err'}
          aria-invalid={errors.consent ? true : undefined} checked={v.consent}
          onChange={e => { set('consent', e.target.checked); if (e.target.checked) setErrors(x => { const n = { ...x }; delete n.consent; return n; }); }}
          onBlur={() => check('consent')} />
        <label htmlFor={prefix + 'consent'}>Я согласен на обработку персональных данных</label>
      </div>
      <span className="field-error" id={prefix + 'consent-err'}>{errors.consent || ''}</span>
      <div className="btn-row"><button className="btn" type="submit" disabled={busy}>Отправить заявку</button></div>
      <div className={'form-status' + (status.kind ? ' ' + status.kind : '')} role="status" aria-live="polite">{status.text}</div>
    </form>
  );
}

/* Окно заявки: одно на всю страницу, открывается кнопками «Оставить заявку» */
export function RequestDialog() {
  const { open, preset } = useStore(dialogStore);
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby="dlg-title" onClose={closeRequestDialog}
      onClick={e => { if (e.target === ref.current) closeRequestDialog(); }}>
      {open && (
        <>
          <div className="dialog-head">
            <h2 id="dlg-title">Оформление заявки</h2>
            <button className="icon-btn" type="button" aria-label="Закрыть окно" onClick={closeRequestDialog}>×</button>
          </div>
          <div className="dialog-body">
            <RequestForm key={preset.key} prefix="dlg-" topic={preset.topic || ''} property={preset.property || ''} comment={preset.comment || ''} />
          </div>
        </>
      )}
    </dialog>
  );
}
