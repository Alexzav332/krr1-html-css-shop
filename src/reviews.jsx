// 8. Отзывы: сводка рейтинга, фильтр по оценке, сортировка, «Показать ещё», форма нового отзыва
import { Fragment, useEffect, useMemo, useState } from 'react';
import * as D from './data.js';
import { api, appStore, useStore, ready, toast, plural } from './store.js';

const DEALS = ['Покупка', 'Продажа', 'Ипотека', 'Аренда'];
const PAGE_SIZE = 9;
const fmtAvg = n => n.toFixed(1).replace('.', ',');
const countText = n => `${n} ${plural(n, ['отзыв', 'отзыва', 'отзывов'])}`;
const hue = name => { let x = 0; for (const ch of name) x = (x * 31 + ch.charCodeAt(0)) % 360; return x; };
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase();
const monthYear = iso => {
  const d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
  return isNaN(d) ? '' : d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
};
function stats(list) {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  list.forEach(r => { counts[r.rating] = (counts[r.rating] || 0) + 1; });
  return { counts, total: list.length, avg: list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0 };
}
const Stars = ({ n }) => (
  <span className="stars" role="img" aria-label={`Оценка ${n} из 5`}>{'★'.repeat(n)}{n < 5 && <span className="off">{'★'.repeat(5 - n)}</span>}</span>
);

function useReviews() {
  const [list, setList] = useState(D.REVIEWS);
  const [error, setError] = useState(false);
  const load = async () => { try { setList(await api.listReviews()); setError(false); } catch { setError(true); } };
  useEffect(() => { ready.then(load); }, []);
  return { list, error, reload: load };
}

/* Главная: актуальная сводка рейтинга */
export function RatingSummary() {
  const { list } = useReviews();
  const { avg, total } = stats(list);
  return (
    <>
      <span className="rating-big" id="rev-avg">{total ? fmtAvg(avg) : '—'}</span>
      <div>
        <span className="stars" id="rev-stars" role="img" aria-label={`Средняя оценка ${fmtAvg(avg)} из 5`}>★★★★★</span>
        <span className="muted" id="rev-count">{`на основе ${countText(total)}`}</span>
      </div>
    </>
  );
}

function ReviewCard({ r }) {
  return (
    <li className="review">
      <div className="review-head">
        <span className="avatar" style={{ '--h': hue(r.name) }} aria-hidden="true">{initials(r.name)}</span>
        <div><strong>{r.name}</strong><small>{[r.deal, monthYear(r.createdAt)].filter(Boolean).join(' · ')}</small></div>
      </div>
      <Stars n={r.rating} />
      <p>{r.text}</p>
    </li>
  );
}

const RULES = {
  name: v => v.name.trim().length >= 2 || 'Введите имя (минимум 2 символа)',
  deal: v => !!v.deal || 'Выберите, с чем мы вам помогли',
  rating: v => v.rating > 0 || 'Поставьте оценку от 1 до 5',
  text: v => { const n = v.text.trim().length; return (n >= 20 && n <= 600) || 'Расскажите подробнее: нужно минимум 20 символов'; },
  consent: v => v.consent || 'Нужно согласие на публикацию отзыва'
};

function ReviewForm({ onPublished }) {
  const user = useStore(appStore, s => s.user);
  const blank = () => ({ name: user ? user.name : '', deal: '', rating: 0, text: '', consent: false });
  const [v, setV] = useState(blank);
  const [err, setErr] = useState({});
  const [status, setStatus] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) setV(s => ({ ...s, name: s.name || user.name })); }, [user]);

  const set = (key, val) => setV(s => ({ ...s, [key]: val }));
  const validate = (key, next = v) => {
    const res = RULES[key](next);
    setErr(e => { const n = { ...e }; if (res === true) delete n[key]; else n[key] = res; return n; });
    return res === true;
  };
  const submit = async e => {
    e.preventDefault(); setStatus({ kind: '', text: '' });
    const found = {};
    Object.keys(RULES).forEach(k => { const r = RULES[k](v); if (r !== true) found[k] = r; });
    setErr(found);
    const first = Object.keys(found)[0];
    if (first) {
      (first === 'rating' ? document.getElementById('rv-r5') : document.getElementById('rv-' + first))?.focus();
      setStatus({ kind: 'err', text: 'Проверьте поля формы: есть ошибки.' });
      return;
    }
    setBusy(true);
    try {
      await api.addReview({ name: v.name.trim(), deal: v.deal, rating: v.rating, text: v.text.trim() });
      setV(blank()); setErr({});
      await onPublished();
      setStatus({ kind: 'ok', text: 'Спасибо! Ваш отзыв опубликован — он в начале списка.' });
      toast('Спасибо за отзыв!', { href: '#rv-list', text: 'Посмотреть' });
    } catch (ex) { setStatus({ kind: 'err', text: ex.message || 'Не удалось отправить отзыв.' }); }
    finally { setBusy(false); }
  };
  const E = key => <span className="field-error" id={`rv-${key}-err`}>{err[key] || ''}</span>;
  const inv = key => (err[key] ? true : undefined);

  return (
    <form noValidate aria-label="Форма отзыва" onSubmit={submit}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="rv-name">Имя</label>
          <input id="rv-name" name="name" type="text" autoComplete="name" required maxLength={60} aria-describedby="rv-name-err" aria-invalid={inv('name')}
            value={v.name} onChange={e => set('name', e.target.value)} onBlur={() => validate('name')} />
          {E('name')}
        </div>
        <div className="field">
          <label htmlFor="rv-deal">С чем мы вам помогли</label>
          <select id="rv-deal" name="deal" required aria-describedby="rv-deal-err" aria-invalid={inv('deal')} value={v.deal}
            onChange={e => { set('deal', e.target.value); validate('deal', { ...v, deal: e.target.value }); }}>
            <option value="">Выберите</option>{DEALS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          {E('deal')}
        </div>
        <fieldset className="star-field full">
          <legend>Ваша оценка</legend>
          <div className="star-input">
            {[5, 4, 3, 2, 1].map(n => (
              <Fragment key={n}>
                <input type="radio" name="rating" id={`rv-r${n}`} value={n} aria-describedby="rv-rating-err" checked={v.rating === n}
                  onChange={() => { set('rating', n); validate('rating', { ...v, rating: n }); }} />
                <label htmlFor={`rv-r${n}`} title={`${n} из 5`}><span className="visually-hidden">{`${n} из 5`}</span><span aria-hidden="true">★</span></label>
              </Fragment>
            ))}
          </div>
          {E('rating')}
        </fieldset>
        <div className="field full">
          <label htmlFor="rv-text">Ваш отзыв</label>
          <textarea id="rv-text" name="text" required maxLength={600} rows={5} aria-describedby="rv-text-hint rv-text-err" aria-invalid={inv('text')}
            value={v.text} onChange={e => set('text', e.target.value)} onBlur={() => validate('text')} />
          <span className="hint" id="rv-text-hint">{`От 20 до 600 символов · ${v.text.length}/600`}</span>
          {E('text')}
        </div>
      </div>
      <div className="check">
        <input type="checkbox" id="rv-consent" name="consent" required aria-describedby="rv-consent-err" aria-invalid={inv('consent')} checked={v.consent}
          onChange={e => { set('consent', e.target.checked); validate('consent', { ...v, consent: e.target.checked }); }} />
        <label htmlFor="rv-consent">Согласен на публикацию отзыва и обработку персональных данных</label>
      </div>
      {E('consent')}
      <div className="btn-row"><button className="btn" type="submit" disabled={busy}>Опубликовать отзыв</button></div>
      <div className={'form-status' + (status.kind ? ' ' + status.kind : '')} role="status" aria-live="polite">{status.text}</div>
    </form>
  );
}

export function ReviewsPage() {
  const { list, error, reload } = useReviews();
  const [filter, setFilter] = useState(0);
  const [sort, setSort] = useState('new');
  const [shown, setShown] = useState(PAGE_SIZE);
  const { counts, avg, total } = useMemo(() => stats(list), [list]);

  const items = useMemo(() => {
    const byDate = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id));
    const sorters = { new: byDate, high: (a, b) => b.rating - a.rating || byDate(a, b), low: (a, b) => a.rating - b.rating || byDate(a, b) };
    return list.filter(r => !filter || r.rating === filter).sort(sorters[sort] || byDate);
  }, [list, filter, sort]);
  const visible = items.slice(0, shown);

  return (
    <div className="container">
      <section className="reviews-top panel" aria-label="Сводка оценок">
        <div className="rating-summary">
          <span className="rating-big" id="rv-avg">{total ? fmtAvg(avg) : '—'}</span>
          <div>
            <span className="stars" id="rv-stars" role="img" aria-label={total ? `Средняя оценка ${fmtAvg(avg)} из 5` : 'Оценок пока нет'}>★★★★★</span>
            <span className="muted" id="rv-total">{total ? `на основе ${countText(total)}` : 'Пока нет отзывов'}</span>
          </div>
        </div>
        <ul className="rating-bars" id="rv-bars" aria-label="Распределение оценок">
          {[5, 4, 3, 2, 1].map(n => {
            const pct = total ? Math.round(counts[n] / total * 100) : 0;
            return (
              <li className="rating-row" key={n}>
                <span className="rb-label">{`${n} ★`}</span>
                <span className="rb-track" aria-hidden="true"><span className="rb-fill" style={{ width: pct + '%' }} /></span>
                <span className="rb-num">{counts[n]}<span className="visually-hidden">{` — ${plural(counts[n], ['отзыв', 'отзыва', 'отзывов'])} с оценкой ${n}`}</span></span>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="reviews-tools">
        <div className="rv-filters" id="rv-filters" role="group" aria-label="Фильтр по оценке">
          {[0, 5, 4, 3, 2, 1].map(n => (
            <button key={n} className="chip-btn rv-chip" type="button" aria-pressed={filter === n}
              onClick={() => { setFilter(n); setShown(PAGE_SIZE); }}>{n === 0 ? `Все (${total})` : `${n} ★ (${counts[n]})`}</button>
          ))}
        </div>
        <div className="field rv-sort">
          <label htmlFor="rv-sort">Сортировка</label>
          <select id="rv-sort" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="new">Сначала новые</option><option value="high">Сначала высокие оценки</option><option value="low">Сначала низкие оценки</option>
          </select>
        </div>
      </div>
      <p className="result-count" id="rv-count" role="status" aria-live="polite">{items.length ? `Показано ${visible.length} из ${items.length}` : ''}</p>
      <ul className="reviews" id="rv-list">
        {error ? <li className="muted">Не удалось загрузить отзывы. Попробуйте обновить страницу.</li>
          : visible.length ? visible.map(r => <ReviewCard key={r.id} r={r} />)
          : <li className="muted">Отзывов с такой оценкой пока нет.</li>}
      </ul>
      {items.length > shown && <div className="btn-row"><button className="btn btn-outline" type="button" onClick={() => setShown(s => s + PAGE_SIZE)}>Показать ещё</button></div>}

      <section className="section" id="review-form" aria-labelledby="rf-title">
        <div className="panel narrow">
          <h2 id="rf-title">Оставить отзыв</h2>
          <p className="muted">Отзыв появится на странице сразу после отправки. Пожалуйста, пишите по делу и без персональных данных третьих лиц.</p>
          <ReviewForm onPublished={async () => { setFilter(0); setSort('new'); setShown(PAGE_SIZE); await reload(); }} />
        </div>
      </section>
    </div>
  );
}
