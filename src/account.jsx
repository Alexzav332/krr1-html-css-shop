// 2. Личный кабинет: вход/регистрация, вкладки «Избранное», «Мои заявки», «Профиль»
import { useCallback, useEffect, useState } from 'react';
import * as D from './data.js';
import { PropertyCard } from './cards.jsx';
import { EMAIL_RE } from './forms.jsx';
import { SearchesTab, useNewMatches } from './searches.jsx';
import { api, appStore, useStore, useProperties, login, register, logout, toast } from './store.js';

/* ----- вход и регистрация ----- */
function AuthForm({ kind }) {
  const isReg = kind === 'reg';
  const [v, setV] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState({});
  const [status, setStatus] = useState('');
  const set = e => setV(s => ({ ...s, [e.target.name]: e.target.value }));

  const submit = async e => {
    e.preventDefault(); setStatus('');
    const found = {};
    if (isReg && v.name.trim().length < 2) found.name = 'Введите имя';
    if (!EMAIL_RE.test(v.email.trim())) found.email = 'Введите корректный e-mail';
    if (v.password.length < 6) found.password = 'Пароль не короче 6 символов';
    setErr(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`${kind}-${first}`)?.focus(); return; }
    try {
      const user = await (isReg ? register({ name: v.name.trim(), email: v.email.trim(), password: v.password }) : login({ email: v.email.trim(), password: v.password }));
      toast('Добро пожаловать, ' + user.name + '!');
    } catch (ex) { setStatus(ex.message); }
  };
  const field = (key, label, type, extra = {}) => {
    const id = `${kind}-${key}`;
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input id={id} name={key} type={type} required aria-describedby={id + '-err'} aria-invalid={err[key] ? true : undefined}
          value={v[key]} onChange={set} {...extra} />
        <span className="field-error" id={id + '-err'}>{err[key] || ''}</span>
      </div>
    );
  };
  return (
    <form noValidate className="panel" aria-labelledby={kind + '-title'} onSubmit={submit}>
      <h2 id={kind + '-title'}>{isReg ? 'Регистрация' : 'Вход'}</h2>
      {isReg && field('name', 'Имя', 'text', { autoComplete: 'name' })}
      {field('email', 'E-mail', 'email', { autoComplete: 'email' })}
      {field('password', 'Пароль', 'password', { autoComplete: isReg ? 'new-password' : 'current-password' })}
      {isReg && <p className="hint">Минимум 6 символов.</p>}
      <button className="btn btn-block" type="submit">{isReg ? 'Создать аккаунт' : 'Войти'}</button>
      <div className={'form-status' + (status ? ' err' : '')} role="status" aria-live="polite">{status}</div>
    </form>
  );
}

/* ----- вкладки ----- */
function Favorites({ user }) {
  const all = useProperties();
  const items = all.filter(p => (user.favorites || []).includes(p.id));
  if (!items.length) {
    return <div className="empty"><p>В избранном пока пусто. Нажмите ♡ на карточке объекта.</p><a className="btn" href="catalog.html">Перейти в каталог</a></div>;
  }
  return (
    <div>
      <p className="muted">{`Сохранено объектов: ${items.length}`}</p>
      <div className="grid">{items.map(p => <PropertyCard key={p.id} p={p} />)}</div>
    </div>
  );
}

const fmtDT = iso => iso ? new Date(iso).toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' }) : '—';

function RequestItem({ r, startOpen, onCancelled }) {
  const prop = D.PROPERTIES.find(p => p.id === r.property);
  const cancelled = r.status === 'cancelled', closed = cancelled || r.status === 'done';
  const st = r.status || 'new';
  const [open, setOpen] = useState(startOpen);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const badge = <span className={'req-status is-' + st}>{{ new: 'Принята в работу', in_work: 'В работе', done: 'Выполнена', cancelled: 'Отменена' }[st] || 'Принята в работу'}</span>;
  const row = (k, v) => <tr key={k}><th scope="row">{k}</th><td>{v || '—'}</td></tr>;

  const cancel = async () => {
    setBusy(true);
    try { await api.cancelRequest(r.id); toast('Заявка отменена.'); onCancelled(String(r.id)); }
    catch (err) { toast(err.message); setBusy(false); }
  };
  return (
    <details className={'req-item' + (cancelled ? ' is-cancelled' : '')} open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="req-title"><strong>{r.topic || 'Заявка'}</strong>{prop && <span className="muted">{' · ' + prop.title}</span>}</span>
        <span className="req-meta">{badge}<small>{fmtDT(r.createdAt)}</small></span>
      </summary>
      <div className="table-wrap req-details">
        <table className="specs"><tbody>
          {row('Номер', '№ ' + String(r.id).slice(-6))}
          {row('Статус', badge)}
          {row('Создана', fmtDT(r.createdAt))}
          {row('Тема', r.topic)}
          {row('Объект', prop ? <a href={'product.html?id=' + encodeURIComponent(prop.id)}>{prop.title}</a> : 'Не выбран')}
          {row('Удобная дата связи', r.date ? new Date(r.date + 'T00:00:00').toLocaleDateString('ru-RU', { dateStyle: 'long' }) : '')}
          {row('Имя', r.name)}{row('Телефон', r.phone)}{row('E-mail', r.email)}{row('Комментарий', r.comment)}
        </tbody></table>
      </div>
      <div className="btn-row req-actions">
        {closed ? <span className="muted">{cancelled ? 'Отменена: ' + fmtDT(r.cancelledAt) : 'Заявка выполнена'}</span>
          : asking ? (
            // отмена в два шага, без confirm(): подтверждение прямо в карточке
            <>
              <span className="req-ask" role="alert">Отменить заявку? Это действие нельзя вернуть.</span>
              <button className="btn btn-sm btn-danger" type="button" autoFocus disabled={busy} onClick={cancel}>Да, отменить</button>
              <button className="btn btn-sm btn-outline" type="button" disabled={busy} onClick={() => setAsking(false)}>Нет, оставить</button>
            </>
          ) : <button className="btn btn-sm btn-outline btn-danger-outline" type="button" onClick={() => setAsking(true)}>Отменить заявку</button>}
      </div>
    </details>
  );
}

function Requests() {
  const version = useStore(appStore, s => s.requestsVersion);
  const [list, setList] = useState(null);
  const [openId, setOpenId] = useState(null);
  const load = useCallback(async () => setList(await api.myRequests()), []);
  useEffect(() => { load(); }, [version, load]);

  if (!list) return <p className="muted">Загрузка…</p>;
  if (!list.length) return <div className="empty"><p>Заявок пока нет.</p><a className="btn" href="order.html">Оставить заявку</a></div>;
  const active = list.filter(r => r.status !== 'cancelled' && r.status !== 'done').length;
  return (
    <div>
      <p className="muted">{`Всего заявок: ${list.length}, активных: ${active}. Нажмите на заявку, чтобы увидеть подробности.`}</p>
      {list.slice().reverse().map(r => (
        <RequestItem key={r.id + r.status} r={r} startOpen={String(r.id) === openId} onCancelled={id => { setOpenId(id); load(); }} />
      ))}
    </div>
  );
}

function Profile({ user }) {
  return (
    <div className="panel narrow">
      <h2>Профиль</h2>
      <table><tbody>
        <tr><th scope="row">Имя</th><td>{user.name}</td></tr>
        <tr><th scope="row">E-mail</th><td>{user.email}</td></tr>
        <tr><th scope="row">В избранном</th><td>{String((user.favorites || []).length)}</td></tr>
      </tbody></table>
      <div className="btn-row">
        {user.role === 'admin' && <a className="btn" href="admin.html">Админ-панель</a>}
        <button className="btn btn-outline" type="button" onClick={async () => { await logout(); toast('Вы вышли из аккаунта.'); }}>Выйти из аккаунта</button>
      </div>
    </div>
  );
}

const TABS = [['favorites', 'Избранное'], ['requests', 'Мои заявки'], ['searches', 'Подписки'], ['profile', 'Профиль']];

function Cabinet({ user }) {
  const fresh = useNewMatches();
  const initial = location.hash.slice(1);
  const [tab, setTab] = useState(TABS.some(t => t[0] === initial) ? initial : 'favorites');
  useEffect(() => { history.replaceState(null, '', '#' + tab); }, [tab]);
  const onKey = e => {
    const keys = TABS.map(t => t[0]), i = keys.indexOf(tab);
    const j = e.key === 'ArrowRight' ? (i + 1) % keys.length : e.key === 'ArrowLeft' ? (i - 1 + keys.length) % keys.length : -1;
    if (j < 0) return;
    e.preventDefault(); setTab(keys[j]);
    requestAnimationFrame(() => document.getElementById('tab-' + keys[j])?.focus());
  };
  return (
    <>
      <p className="muted">{'Здравствуйте, ' + user.name + '!'}</p>
      <div className="tabs" role="tablist" aria-label="Разделы кабинета" onKeyDown={onKey}>
        {TABS.map(([key, label]) => (
          <button key={key} className="tab" role="tab" type="button" id={'tab-' + key} aria-controls="tab-panel"
            aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{label}{key === 'searches' && fresh > 0 ? ` (${fresh})` : ''}</button>
        ))}
      </div>
      <div role="tabpanel" id="tab-panel" tabIndex={0} aria-labelledby={'tab-' + tab}>
        {tab === 'favorites' && <Favorites user={user} />}
        {tab === 'requests' && <Requests />}
        {tab === 'searches' && <SearchesTab />}
        {tab === 'profile' && <Profile user={user} />}
      </div>
    </>
  );
}

export function AccountPage() {
  const { ready, user, server } = useStore(appStore);
  if (!ready) return <p className="muted">Загрузка…</p>;
  if (user) return <Cabinet user={user} />;
  return (
    <>
      <p className="muted">Войдите или зарегистрируйтесь, чтобы сохранять избранные объекты и следить за заявками.</p>
      <div className="auth-grid"><AuthForm kind="login" /><AuthForm kind="reg" /></div>
      {!server && <p className="hint" style={{ marginTop: '1rem' }}>Режим без сервера: данные хранятся только в вашем браузере.</p>}
    </>
  );
}
