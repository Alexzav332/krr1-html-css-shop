// Страницы: главная, каталог, категории, объект (с ипотечным калькулятором)
import { useEffect, useMemo, useRef, useState } from 'react';
import * as D from './data.js';
import { PropertyCard, Gallery, FavButton, StatusBadge, galleryOf } from './cards.jsx';
import { useProperties, useStore, recentStore, clearRecent, pushRecent, appStore, ready, plural } from './store.js';
import { EMPTY, filterProperties } from './filters.js';
import { SaveSearchButton } from './searches.jsx';
import { Viewing } from './viewing.jsx';
import { Invest } from './invest.jsx';

/* ===== Главная ===== */
export function Popular() {
  const all = useProperties();
  return all.filter(p => p.popular).slice(0, 6).map(p => <PropertyCard key={p.id} p={p} />);
}

export function StatusLine() {
  const all = useProperties();
  useEffect(() => { D.runConsoleDemo(); }, []);      // ПР 12: проверка функций в консоли
  return `В базе сейчас ${all.length} объектов — от ${D.formatPrice(Math.min(...all.map(p => p.price)))}.`;
}

/* ===== «Вы смотрели» ===== */
export function Recent({ className = 'container' }) {
  const all = useProperties();
  const ids = useStore(recentStore, s => s.ids);
  const items = ids.map(id => all.find(p => p.id === id)).filter(Boolean).slice(0, 4);
  if (!items.length) return null;
  return (
    <section className="section" id="recent" aria-labelledby="recent-title">
      <div className={className === 'container' ? 'container' : undefined}>
        <div className="section-head recent-head">
          <div><h2 id="recent-title">Вы смотрели</h2><p>Объекты, которые вы открывали недавно.</p></div>
          <button className="btn btn-outline btn-sm" type="button" onClick={clearRecent}>Очистить</button>
        </div>
        <div className="grid" id="recent-grid">{items.map(p => <PropertyCard key={p.id} p={p} />)}</div>
      </div>
    </section>
  );
}

/* ===== 5. Каталог: поиск, фильтры, сортировка, адрес страницы отражает фильтры ===== */
const fromUrl = () => { const sp = new URLSearchParams(location.search); const f = { ...EMPTY }; Object.keys(f).forEach(k => { if (sp.has(k)) f[k] = sp.get(k); }); return f; };

export function Catalog() {
  const all = useProperties();
  const [f, setF] = useState(fromUrl);
  const set = e => setF(s => ({ ...s, [e.target.name]: e.target.value }));

  const list = useMemo(() => filterProperties(all, f), [all, f]);

  useEffect(() => {
    const next = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    history.replaceState(null, '', next.toString() ? '?' + next : location.pathname);
  }, [f]);

  return (
    <>
      <form id="filters" className="filters" role="search" aria-label="Фильтры каталога" onSubmit={e => e.preventDefault()} onReset={e => { e.preventDefault(); setF(EMPTY); }}>
        <div className="field"><label htmlFor="f-q">Поиск</label>
          <input id="f-q" name="q" type="search" placeholder="Район, улица, название" value={f.q} onChange={set} /></div>
        <div className="field"><label htmlFor="f-cat">Тип</label>
          <select id="f-cat" name="cat" value={f.cat} onChange={set}>
            <option value="">Любой</option>
            {Object.entries(D.CATEGORIES).map(([k, v]) => <option key={k} value={k}>{k === 'flat' ? 'Квартиры' : v}</option>)}
          </select></div>
        <div className="field"><label htmlFor="f-rooms">Комнат</label>
          <select id="f-rooms" name="rooms" value={f.rooms} onChange={set}>
            <option value="">Любое</option><option value="0">Студия</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4 и больше</option>
          </select></div>
        <div className="field"><label htmlFor="f-max">Цена до</label>
          <select id="f-max" name="max" value={f.max} onChange={set}>
            <option value="">Любая</option><option value="10000000">10 млн ₽</option><option value="20000000">20 млн ₽</option><option value="40000000">40 млн ₽</option><option value="100000000">100 млн ₽</option>
          </select></div>
        <div className="field"><label htmlFor="f-sort">Сортировка</label>
          <select id="f-sort" name="sort" value={f.sort} onChange={set}>
            <option value="">По умолчанию</option><option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option><option value="area-desc">По площади</option>
          </select></div>
        <button className="btn btn-outline" type="reset">Сбросить</button>
      </form>
      <div className="result-row">
        <p className="result-count" id="result-count" role="status" aria-live="polite">{list.length ? `Найдено объектов: ${list.length}` : 'Ничего не найдено'}</p>
        <SaveSearchButton f={f} matches={list} />
      </div>
      <div className="grid" id="catalog-grid">{list.map(p => <PropertyCard key={p.id} p={p} />)}</div>
      {!list.length && <div className="empty" id="catalog-empty"><p>По вашему запросу ничего не нашлось. Попробуйте изменить фильтры.</p></div>}
      <Recent className="" />
    </>
  );
}

/* ===== Категории ===== */
export function CatCount({ catCount }) {
  const n = useProperties().filter(p => p.category === catCount).length;
  return `${n} ${plural(n, ['объект', 'объекта', 'объектов'])}`;
}

/* ===== 6. Ипотечный калькулятор: расчёт делает Go-сервер, без него — браузер ===== */
const yearsWord = v => (v % 10 === 1 && v !== 11 ? 'год' : (v % 10 >= 2 && v % 10 <= 4 && (v < 10 || v > 20)) ? 'года' : 'лет');

function calcLocal(price, downPct, ratePct, years) {
  const loan = Math.round(price * (1 - downPct / 100));
  const n = years * 12, r = ratePct / 100 / 12;
  const pay = r === 0 ? loan / n : loan * r / (1 - Math.pow(1 + r, -n));
  const total = pay * n;
  return { monthly: Math.round(pay), loan, overpayment: Math.round(total - loan), total: Math.round(total) };
}

function Slider({ id, label, min, max, step, value, onChange, text }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}: <output htmlFor={id} id={id + '-out'}>{text}</output></label>
      <input type="range" id={id} className="calc-range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} />
    </div>
  );
}

export function Mortgage({ p }) {
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(p.category === 'new' ? 6 : 12);
  const [term, setTerm] = useState(20);
  const [fromServer, setFromServer] = useState(null);
  const [source, setSource] = useState('');
  const local = useMemo(() => calcLocal(p.price, down, rate, term), [p.price, down, rate, term]);

  useEffect(() => {
    let cancelled = false;
    setFromServer(null);
    const t = setTimeout(async () => {
      await ready;
      if (!appStore.get().server) { setSource('Расчёт выполнен в браузере.'); return; }
      try {
        const res = await fetch('api/mortgage?' + new URLSearchParams({ id: p.id, down, rate, years: term }));
        const m = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(m.error);
        setFromServer(m); setSource('Расчёт выполнен на сервере (Go).');
      } catch { if (!cancelled) setSource('Расчёт выполнен в браузере.'); }
    }, 150);
    return () => { cancelled = true; clearTimeout(t); };
  }, [p.id, down, rate, term]);

  const m = fromServer || local;
  return (
    <section className="panel calc" aria-labelledby="calc-title">
      <h2 id="calc-title">Ипотечный калькулятор</h2>
      <p className="muted">{`Стоимость объекта: ${D.formatPrice(p.price)}. Расчёт ориентировочный — точные условия назовёт банк.`}</p>
      <div className="calc-grid">
        <div className="calc-controls">
          <Slider id="calc-down" label="Первоначальный взнос" min={10} max={90} step={5} value={down} onChange={setDown}
            text={`${down}% · ${D.formatPrice(Math.round(p.price * down / 100))}`} />
          <Slider id="calc-rate" label="Ставка" min={1} max={25} step={0.5} value={rate} onChange={setRate}
            text={String(rate).replace('.', ',') + '% годовых'} />
          <Slider id="calc-term" label="Срок" min={1} max={30} step={1} value={term} onChange={setTerm}
            text={`${term} ${yearsWord(term)}`} />
        </div>
        <div className="calc-result" aria-live="polite" aria-atomic="true">
          <div className="calc-monthly"><span className="muted">Платёж в месяц</span><strong id="calc-monthly" className="calc-big">{D.formatPrice(m.monthly)}</strong></div>
          <dl className="calc-list">
            <div className="calc-res"><dt>Сумма кредита</dt><dd>{D.formatPrice(m.loan)}</dd></div>
            <div className="calc-res"><dt>Переплата</dt><dd>{D.formatPrice(m.overpayment)}</dd></div>
            <div className="calc-res"><dt>Всего выплатите</dt><dd>{D.formatPrice(m.total)}</dd></div>
          </dl>
        </div>
      </div>
      <p className="hint" id="calc-source">{source}</p>
      <div className="btn-row">
        <button className="btn" type="button" data-open-request="" data-property-id={p.id} data-topic="Ипотека">Получить расчёт от менеджера</button>
      </div>
    </section>
  );
}

/* ===== Страница объекта ===== */
function ProductGallery({ p }) {
  const gal = useRef(null);
  const [cur, setCur] = useState(0);
  const names = galleryOf(p);
  return (
    <div>
      <div className="product-media">
        <Gallery ref={gal} p={p} sizes="(min-width: 900px) 55vw, 100vw" eager onChange={setCur} />
        <StatusBadge p={p} />
      </div>
      <div className="g-thumbs" role="group" aria-label="Миниатюры фото">
        {names.map((n, i) => (
          <button key={n} className="g-thumb" type="button" aria-label={`Показать фото ${i + 1}`} aria-current={i === cur} onClick={() => gal.current.goTo(i)}>
            <img src={`images/${n}-480.webp`} alt="" width="88" height="62" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}

function useProductMeta(p) {
  useEffect(() => {
    if (!p) { document.title = 'Объект не найден — Квадрат'; return; }
    const desc = `${p.title}: ${D.makeShortDescription(p)}. ${D.formatPrice(p.price)}.`;
    document.title = `${p.title} — Квадрат`;
    const set = (sel, val) => { const m = document.querySelector(sel); if (m) m.setAttribute('content', val); };
    set('meta[name="description"]', desc);
    set('meta[property="og:title"]', document.title);
    set('meta[property="og:description"]', desc);
    const img = new URL(`images/${p.image}-800.webp`, location.href).href;
    set('meta[property="og:image"]', img);
    const canon = document.querySelector('link[rel="canonical"]');
    if (canon) canon.href = new URL(`product.html?id=${p.id}`, canon.href).href;
    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: p.description, image: img,
      offers: { '@type': 'Offer', priceCurrency: 'RUB', price: p.price, availability: 'https://schema.org/InStock' }
    });
    document.head.append(ld);
    const crumb = document.getElementById('crumb-current'); if (crumb) crumb.textContent = p.title;
    pushRecent(p.id);
    return () => ld.remove();
  }, [p && p.id]);
}

export function ProductPage() {
  const all = useProperties();
  const id = new URLSearchParams(location.search).get('id');
  const p = all.find(x => x.id === id);
  useProductMeta(p);

  if (!p) {
    return <div className="empty" id="product-missing"><h1 style={{ fontSize: '1.6rem' }}>Объект не найден</h1><p>Возможно, ссылка устарела.</p><a className="btn" href="catalog.html">Вернуться в каталог</a></div>;
  }
  const row = (k, v) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>;
  const similar = all.filter(x => x.category === p.category && x.id !== p.id).slice(0, 3);
  const saved = p.savings || (p.oldPrice - p.price), pct = p.discount || D.calcDiscount(p.price, p.oldPrice);
  return (
    <>
      <div id="product">
        <div className="product-layout">
          <ProductGallery key={p.id} p={p} />
          <div>
            <h1>{p.title}</h1>
            <p className="muted">{`${p.district} · ${p.address}`}</p>
            <p className="product-price">{D.formatPrice(p.price)}{p.oldPrice > p.price && <span className="price-old" style={{ fontSize: '1rem', marginLeft: '.6rem' }}>{D.formatPrice(p.oldPrice)}</span>}</p>
            {p.oldPrice > p.price && <p className="savings">{`Выгода ${D.formatPrice(saved)} (−${pct}%)`}</p>}
            <p>{p.description}</p>
            <ul className="chips" aria-label="Особенности">{p.features.map(f => <li key={f}>{f}</li>)}</ul>
            <div className="btn-row">
              <a className="btn" href="#viewing">Записаться на просмотр</a>
              <FavButton p={p} label="В избранное" inline />
            </div>
          </div>
        </div>
        <h2 style={{ marginTop: '2rem' }}>Характеристики</h2>
        <div className="table-wrap">
          <table className="specs">
            <caption className="visually-hidden">Характеристики объекта</caption>
            <tbody>
              {row('Тип', D.CATEGORIES[p.category])}{row('Район', p.district)}{row('Адрес', p.address)}
              {row('Площадь', p.area + ' м²')}{row('Комнат', p.rooms === 0 ? 'Студия / свободная планировка' : String(p.rooms))}
              {row('Этаж', p.category === 'house' ? 'Этажей: ' + p.floors : p.floor + ' из ' + p.floors)}
              {row('Год', String(p.year))}{row('Цена за м²', D.formatPrice(p.pricePerSqm || D.pricePerSqm(p)))}
            </tbody>
          </table>
        </div>
        <Mortgage key={p.id} p={p} />
        <Invest key={'inv' + p.id} p={p} />
        <Viewing key={'view' + p.id} p={p} />
      </div>
      {similar.length > 0 && (
        <section id="similar" className="section" aria-labelledby="sim-title">
          <h2 id="sim-title">Похожие объекты</h2>
          <div className="grid" id="similar-grid">{similar.map(x => <PropertyCard key={x.id} p={x} />)}</div>
        </section>
      )}
    </>
  );
}
