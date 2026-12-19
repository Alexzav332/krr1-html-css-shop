// 16. Админ-панель: заявки (смена статуса), объекты (добавить/изменить/удалить), отзывы (удалить).
// Доступ только у роли admin. На сервере роль проверяет Go (backend/admin.go), в режиме без сервера это демо.
import { useCallback, useEffect, useState } from 'react';
import * as D from './data.js';
import { api, appStore, useStore, useProperties, reloadProperties, toast } from './store.js';

export const STATUSES = { new: 'Новая', in_work: 'В работе', done: 'Выполнена', cancelled: 'Отменена' };
const fmtDT = iso => iso ? new Date(iso).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const IMAGES = Array.from({ length: 12 }, (_, i) => 'obj-' + (i + 1));

/* ----- заявки ----- */
function RequestsTab() {
  const props = useProperties();
  const [list, setList] = useState(null), [filter, setFilter] = useState('');
  const load = useCallback(async () => { try { setList(await api.admin.requests()); } catch (e) { toast(e.message); setList([]); } }, []);
  useEffect(() => { load(); }, [load]);
  if (!list) return <p className="muted">Загрузка…</p>;

  const change = async (r, status) => {
    try { await api.admin.setStatus(r, status); setList(l => l.map(x => x === r ? { ...x, status } : x)); toast('Статус обновлён: ' + STATUSES[status]); }
    catch (e) { toast(e.message); }
  };
  const rows = list.filter(r => !filter || (r.status || 'new') === filter).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return (
    <div>
      <div className="field admin-filter"><label htmlFor="adm-status">Показать</label>
        <select id="adm-status" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">Все заявки ({list.length})</option>
          {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></div>
      {!rows.length ? <div className="empty"><p>Заявок нет.</p></div> : (
        <div className="table-wrap"><table className="admin-table">
          <thead><tr><th>Дата</th><th>Клиент</th><th>Тема и объект</th><th>Статус</th></tr></thead>
          <tbody>{rows.map(r => {
            const prop = props.find(p => p.id === r.property);
            return (
              <tr key={r.id + (r.owner || '')}>
                <td>{fmtDT(r.createdAt)}</td>
                <td><strong>{r.name}</strong><br /><span className="muted">{r.phone}</span><br /><span className="muted">{r.email}</span></td>
                <td>{r.topic}{prop && <><br /><span className="muted">{prop.title}</span></>}{r.comment && <><br /><small className="muted">{r.comment}</small></>}</td>
                <td><select aria-label={'Статус заявки ' + r.name} value={r.status || 'new'} onChange={e => change(r, e.target.value)}>
                  {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
              </tr>);
          })}</tbody></table></div>
      )}
    </div>
  );
}

/* ----- объекты ----- */
const BLANK = { id: '', title: '', category: 'flat', district: '', address: '', price: '', oldPrice: '', area: '', rooms: '1', floor: '1', floors: '1', year: '2020',
  image: 'obj-1', lat: '', lng: '', description: '', features: '', popular: false, isNew: false, isHit: false };
const toForm = p => ({ ...BLANK, ...p, price: String(p.price), oldPrice: String(p.oldPrice || ''), area: String(p.area), rooms: String(p.rooms), floor: String(p.floor),
  floors: String(p.floors), year: String(p.year), lat: p.lat == null ? '' : String(p.lat), lng: p.lng == null ? '' : String(p.lng), features: (p.features || []).join(', ') });

function validate(f) {
  const e = {};
  if (f.title.trim().length < 3) e.title = 'Введите название (минимум 3 символа)';
  if (f.district.trim().length < 2) e.district = 'Укажите район';
  if (!(Number(f.price) > 0)) e.price = 'Цена должна быть больше нуля';
  if (!(Number(f.area) > 0)) e.area = 'Площадь должна быть больше нуля';
  if (Number(f.floor) < 0 || Number(f.floors) < 1) e.floors = 'Проверьте этаж и этажность';
  // координаты необязательны, но только парой: иначе объект встанет в центр района
  const hasLat = f.lat.trim() !== '', hasLng = f.lng.trim() !== '';
  if (hasLat !== hasLng) e.lat = 'Укажите обе координаты или оставьте поля пустыми';
  else if (hasLat && !(Math.abs(Number(f.lat)) <= 90 && Math.abs(Number(f.lng)) <= 180)) e.lat = 'Широта от −90 до 90, долгота от −180 до 180';
  return e;
}

function PropertyForm({ initial, onDone, onCancel }) {
  const isNew = !initial;
  const [f, setF] = useState(initial ? toForm(initial) : BLANK);
  const [err, setErr] = useState({}), [busy, setBusy] = useState(false);
  const set = e => setF(s => ({ ...s, [e.target.name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const field = (name, label, type = 'text', extra = {}) => (
    <div className="field"><label htmlFor={'pf-' + name}>{label}</label>
      <input id={'pf-' + name} name={name} type={type} value={f[name]} onChange={set} aria-invalid={err[name] ? true : undefined} {...extra} />
      <span className="field-error">{err[name] || ''}</span></div>
  );
  const submit = async e => {
    e.preventDefault();
    const found = validate(f); setErr(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const p = { ...(initial || {}), id: f.id || 'obj-' + Date.now().toString(36), category: f.category, title: f.title.trim(), district: f.district.trim(), address: f.address.trim(),
      price: Number(f.price), oldPrice: Number(f.oldPrice) || 0, area: Number(f.area), rooms: Number(f.rooms), floor: Number(f.floor), floors: Number(f.floors), year: Number(f.year),
      image: f.image, popular: f.popular, isNew: f.isNew, isHit: f.isHit, description: f.description.trim(),
      features: f.features.split(',').map(s => s.trim()).filter(Boolean) };
    if (f.lat.trim() !== '') { p.lat = Number(f.lat); p.lng = Number(f.lng); } else { delete p.lat; delete p.lng; }
    try { await api.admin.saveProperty(p, isNew); await reloadProperties(); toast(isNew ? 'Объект добавлен.' : 'Изменения сохранены.'); onDone(); }
    catch (ex) { toast(ex.message || 'Не удалось сохранить.'); setBusy(false); }
  };
  return (
    <form className="panel admin-form" noValidate onSubmit={submit} aria-label={isNew ? 'Новый объект' : 'Редактирование объекта'}>
      <h3>{isNew ? 'Новый объект' : 'Редактирование: ' + initial.title}</h3>
      <div className="form-grid">
        {field('title', 'Название')}
        <div className="field"><label htmlFor="pf-category">Тип</label>
          <select id="pf-category" name="category" value={f.category} onChange={set}>{Object.entries(D.CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {field('district', 'Район')}{field('address', 'Адрес')}
        {field('price', 'Цена, ₽', 'number', { min: 0 })}{field('oldPrice', 'Старая цена, ₽ (если есть скидка)', 'number', { min: 0 })}
        {field('area', 'Площадь, м²', 'number', { min: 0, step: '0.1' })}{field('rooms', 'Комнат (0 — студия)', 'number', { min: 0 })}
        {field('floor', 'Этаж', 'number', { min: 0 })}{field('floors', 'Этажей в доме', 'number', { min: 1 })}
        {field('year', 'Год постройки', 'number')}
        {field('lat', 'Широта (для карты, например 55.7558)', 'number', { step: 'any' })}{field('lng', 'Долгота (например 37.6173)', 'number', { step: 'any' })}
        <div className="field"><label htmlFor="pf-image">Фото</label>
          <select id="pf-image" name="image" value={f.image} onChange={set}>{IMAGES.map(i => <option key={i}>{i}</option>)}</select></div>
        <div className="field full"><label htmlFor="pf-description">Описание</label><textarea id="pf-description" name="description" maxLength={600} value={f.description} onChange={set} /></div>
        <div className="field full"><label htmlFor="pf-features">Особенности (через запятую)</label><input id="pf-features" name="features" value={f.features} onChange={set} /></div>
      </div>
      <div className="admin-flags">
        {[['popular', 'На главной'], ['isNew', 'Новинка'], ['isHit', 'Хит']].map(([k, l]) => (
          <label className="check" key={k}><input type="checkbox" name={k} checked={f[k]} onChange={set} /><span>{l}</span></label>))}
      </div>
      <div className="btn-row">
        <button className="btn" type="submit" disabled={busy}>{isNew ? 'Добавить' : 'Сохранить'}</button>
        <button className="btn btn-outline" type="button" onClick={onCancel}>Отмена</button>
      </div>
    </form>
  );
}

function PropertiesTab() {
  const all = useProperties();
  const [edit, setEdit] = useState(null);       // null | 'new' | объект
  const [asking, setAsking] = useState('');
  const remove = async id => {
    try { await api.admin.deleteProperty(id); await reloadProperties(); toast('Объект удалён.'); setAsking(''); } catch (e) { toast(e.message); }
  };
  if (edit) return <PropertyForm initial={edit === 'new' ? null : edit} onDone={() => setEdit(null)} onCancel={() => setEdit(null)} />;
  return (
    <div>
      <div className="btn-row" style={{ marginTop: 0 }}><button className="btn" type="button" onClick={() => setEdit('new')}>+ Добавить объект</button></div>
      <div className="table-wrap"><table className="admin-table">
        <thead><tr><th>Объект</th><th>Район</th><th>Цена</th><th>Действия</th></tr></thead>
        <tbody>{all.map(p => (
          <tr key={p.id}>
            <td><strong>{p.title}</strong><br /><span className="muted">{D.CATEGORIES[p.category]}</span></td>
            <td>{p.district}</td><td>{D.formatPrice(p.price)}</td>
            <td>{asking === p.id
              ? <><span role="alert">Удалить?</span> <button className="btn btn-sm btn-danger" type="button" autoFocus onClick={() => remove(p.id)}>Да</button> <button className="btn btn-sm btn-outline" type="button" onClick={() => setAsking('')}>Нет</button></>
              : <><button className="btn btn-sm btn-outline" type="button" onClick={() => setEdit(p)}>Изменить</button> <button className="btn btn-sm btn-outline btn-danger-outline" type="button" onClick={() => setAsking(p.id)}>Удалить</button></>}</td>
          </tr>))}</tbody></table></div>
    </div>
  );
}

/* ----- отзывы ----- */
function ReviewsTab() {
  const [list, setList] = useState(null), [asking, setAsking] = useState('');
  const load = useCallback(async () => setList(await api.listReviews()), []);
  useEffect(() => { load(); }, [load]);
  if (!list) return <p className="muted">Загрузка…</p>;
  const remove = async id => { try { await api.admin.deleteReview(id); toast('Отзыв удалён.'); setAsking(''); load(); } catch (e) { toast(e.message); } };
  if (!list.length) return <div className="empty"><p>Отзывов нет.</p></div>;
  return (
    <div>{list.slice().reverse().map(r => (
      <article className="panel admin-review" key={r.id}>
        <p><strong>{r.name}</strong> <span className="muted">{`· ${r.deal} · ${'★'.repeat(r.rating)} · ${r.createdAt}`}</span></p>
        <p>{r.text}</p>
        {asking === r.id
          ? <div className="btn-row"><span role="alert">Удалить отзыв?</span><button className="btn btn-sm btn-danger" type="button" autoFocus onClick={() => remove(r.id)}>Да, удалить</button><button className="btn btn-sm btn-outline" type="button" onClick={() => setAsking('')}>Нет</button></div>
          : <button className="btn btn-sm btn-outline btn-danger-outline" type="button" onClick={() => setAsking(r.id)}>Удалить</button>}
      </article>))}</div>
  );
}

const TABS = [['requests', 'Заявки'], ['properties', 'Объекты'], ['reviews', 'Отзывы']];
export function AdminPage() {
  const { ready, user, server } = useStore(appStore);
  const initial = location.hash.slice(1);
  const [tab, setTab] = useState(TABS.some(t => t[0] === initial) ? initial : 'requests');
  useEffect(() => { history.replaceState(null, '', '#' + tab); }, [tab]);

  if (!ready) return <p className="muted">Загрузка…</p>;
  if (!user) return <div className="empty"><p>Админ-панель доступна только после входа.</p><a className="btn" href="account.html">Войти</a></div>;
  if (user.role !== 'admin') return <div className="empty"><h2>Нет доступа</h2><p>Этот раздел только для администратора.</p><a className="btn" href="index.html">На главную</a></div>;
  return (
    <>
      {!server && <p className="hint">Режим без сервера: правки сохраняются только в этом браузере. С Go-сервером данные пишутся в JSON-файлы.</p>}
      <div className="tabs" role="tablist" aria-label="Разделы админ-панели">
        {TABS.map(([k, l]) => <button key={k} className="tab" role="tab" type="button" aria-selected={tab === k} id={'adm-' + k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div role="tabpanel" aria-labelledby={'adm-' + tab}>
        {tab === 'requests' && <RequestsTab />}{tab === 'properties' && <PropertiesTab />}{tab === 'reviews' && <ReviewsTab />}
      </div>
    </>
  );
}
