'use strict';
(() => {
  const D = window.KV_DATA, { $, $$, h, store } = window.KV;
  const page = document.body.dataset.page;

  async function loadProperties() {
    try {
      const res = await fetch('api/properties', { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data.properties) && data.properties.length) return data.properties;
    } catch (e) { /* без сервера — берём локальные данные */ }
    return D.PROPERTIES;
  }

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // галерея: p.images (если задано в данных) или основное фото + 3 дополнительных (-g1, -g2, -g3)
  const galleryOf = p => (p.images && p.images.length) ? p.images : [p.image, p.image + '-g1', p.image + '-g2', p.image + '-g3'];

  function imageEl(p, sizes, lazy = true, i = 0) {
    const name = galleryOf(p)[i];
    return h('img', {
      src: `images/${name}-800.webp`,
      srcset: `images/${name}-480.webp 480w, images/${name}-800.webp 800w`,
      sizes, width: 800, height: 560,
      alt: i === 0 ? `${p.title}, ${p.district} — внешний вид` : `${p.title} — фото ${i + 1} из ${galleryOf(p).length}`,
      loading: lazy ? 'lazy' : 'eager', decoding: 'async'
    });
  }

  // карусель: свайп на телефоне, стрелки и точки на десктопе
  function buildGallery(p, sizes, opts = {}) {
    const names = galleryOf(p);
    const track = h('div', { class: 'g-track' }, names.map((_, i) => {
      const img = imageEl(p, sizes, i > 0 || !opts.eager, i);
      return opts.href ? h('a', { class: 'g-slide', href: opts.href, tabindex: '-1', 'aria-hidden': 'true' }, img) : h('div', { class: 'g-slide' }, img);
    }));
    const dots = h('div', { class: 'g-dots', 'aria-hidden': 'true' }, names.map(() => h('i')));
    const go = d => track.scrollBy({ left: d * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
    const prev = h('button', { class: 'g-btn g-prev', type: 'button', 'aria-label': 'Предыдущее фото', text: '‹', onclick: () => go(-1) });
    const next = h('button', { class: 'g-btn g-next', type: 'button', 'aria-label': 'Следующее фото', text: '›', onclick: () => go(1) });
    const wrap = h('div', { class: 'gallery', role: 'group', 'aria-roledescription': 'карусель', 'aria-label': 'Фотографии: ' + p.title }, track, prev, next, dots);
    let cur = -1;
    const sync = () => {
      const i = Math.max(0, Math.min(names.length - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
      if (i === cur) return; cur = i;
      Array.from(dots.children).forEach((d, k) => d.classList.toggle('on', k === i));
      prev.hidden = i === 0; next.hidden = i === names.length - 1;
      wrap.dispatchEvent(new CustomEvent('g:change', { detail: i }));
    };
    track.addEventListener('scroll', sync, { passive: true });
    wrap.goTo = i => track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
    sync();
    return wrap;
  }

  function createCard(p) {
    const status = D.getStatus(p);
    const url = `product.html?id=${encodeURIComponent(p.id)}`;
    return h('article', { class: 'card' },
      h('div', { class: 'card-media' },
        buildGallery(p, '(min-width: 1180px) 270px, (min-width: 640px) 33vw, 100vw', { href: url }),
        status ? h('span', { class: 'badge badge-' + status.kind, text: status.text }) : null,
        h('button', { class: 'fav-btn', type: 'button', 'data-fav': p.id, 'data-title': p.title, 'aria-pressed': 'false', 'aria-label': 'Добавить в избранное: ' + p.title, text: '♡' })),
      h('div', { class: 'card-body' },
        h('span', { class: 'card-cat', text: D.CATEGORIES[p.category] + ' · ' + D.roomsLabel(p) }),
        h('h3', {}, h('a', { href: url, text: p.title })),
        h('p', { class: 'card-text', text: D.makeShortDescription(p) }),
        h('div', { class: 'price-row' },
          h('span', { class: 'price', text: D.formatPrice(p.price) }),
          p.oldPrice > p.price ? h('span', { class: 'price-old' }, h('span', { class: 'visually-hidden', text: 'Старая цена: ' }), D.formatPrice(p.oldPrice)) : null),
        h('div', { class: 'card-actions' },
          h('a', { class: 'btn btn-outline btn-sm', href: url, text: 'Подробнее' }),
          h('button', { class: 'btn btn-sm', type: 'button', 'data-open-request': '', 'data-property-id': p.id, text: 'Оставить заявку' }))));
  }
  window.KV.createCard = createCard;

  function renderGrid(host, items) {
    host.replaceChildren(...items.map(createCard));
    window.KV.syncFavButtons();
  }


  /* ===== «Вы смотрели»: последние открытые объекты (localStorage) ===== */
  const RECENT_KEY = 'kv-recent', RECENT_MAX = 8;
  function pushRecent(id) {
    const list = store.get(RECENT_KEY, []).filter(x => x !== id);
    list.unshift(id);
    store.set(RECENT_KEY, list.slice(0, RECENT_MAX));
  }
  function renderRecent(all) {
    const section = $('#recent'); if (!section) return;
    const items = store.get(RECENT_KEY, []).map(id => all.find(p => p.id === id)).filter(Boolean).slice(0, 4);
    section.hidden = items.length === 0;
    if (items.length) renderGrid($('#recent-grid'), items);
    const clear = $('#recent-clear');
    if (clear && !clear.dataset.bound) {
      clear.dataset.bound = '1';
      clear.addEventListener('click', () => { store.del(RECENT_KEY); section.hidden = true; $('#recent-grid').replaceChildren(); });
    }
  }

  /* ===== Ипотечный калькулятор (аннуитетный платёж) ===== */
  function buildMortgage(p) {
    const defRate = p.category === 'new' ? 6 : 12;
    const slider = (id, label, min, max, step, value, fmt) => {
      const input = h('input', { type: 'range', id, min, max, step, value, class: 'calc-range' });
      const out = h('output', { for: id, id: id + '-out' });
      const sync = () => { out.textContent = fmt(Number(input.value)); };
      input.addEventListener('input', sync); sync();
      return h('div', { class: 'field' }, h('label', { for: id }, label + ': ', out), input);
    };
    const down = slider('calc-down', 'Первоначальный взнос', 10, 90, 5, 20, v => `${v}% · ${D.formatPrice(Math.round(p.price * v / 100))}`);
    const rate = slider('calc-rate', 'Ставка', 1, 25, 0.5, defRate, v => String(v).replace('.', ',') + '% годовых');
    const term = slider('calc-term', 'Срок', 1, 30, 1, 20, v => `${v} ${v % 10 === 1 && v !== 11 ? 'год' : (v % 10 >= 2 && v % 10 <= 4 && (v < 10 || v > 20)) ? 'года' : 'лет'}`);
    const res = (label, id) => h('div', { class: 'calc-res' }, h('dt', { text: label }), h('dd', { id }));
    const monthly = h('div', { class: 'calc-monthly' }, h('span', { class: 'muted', text: 'Платёж в месяц' }), h('strong', { id: 'calc-monthly', class: 'calc-big' }));
    const details = h('dl', { class: 'calc-list' }, res('Сумма кредита', 'calc-loan'), res('Переплата', 'calc-over'), res('Всего выплатите', 'calc-total'));
    const result = h('div', { class: 'calc-result', 'aria-live': 'polite', 'aria-atomic': 'true' }, monthly, details);

    const fill = m => {
      $('#calc-monthly', root).textContent = D.formatPrice(m.monthly);
      $('#calc-loan', root).textContent = D.formatPrice(m.loan);
      $('#calc-over', root).textContent = D.formatPrice(m.overpayment);
      $('#calc-total', root).textContent = D.formatPrice(m.total);
    };
    const setSource = txt => { $('#calc-source', root).textContent = txt; };
    // расчёт в браузере — мгновенный и работает без сервера
    function calcLocal() {
      const loan = Math.round(p.price * (1 - Number($('#calc-down', root).value) / 100));
      const years = Number($('#calc-term', root).value), n = years * 12, r = Number($('#calc-rate', root).value) / 100 / 12;
      const pay = r === 0 ? loan / n : loan * r / (1 - Math.pow(1 + r, -n));
      const total = pay * n;
      return { monthly: Math.round(pay), loan, overpayment: Math.round(total - loan), total: Math.round(total) };
    }
    // если запущен Go-сервер, итоговые цифры берём у него (GET /api/mortgage)
    let timer, seq = 0;
    async function fromServer() {
      await window.KV.ready;
      if (!window.KV.App.server) { setSource('Расчёт выполнен в браузере.'); return; }
      const mine = ++seq;
      const qs = new URLSearchParams({ id: p.id, down: $('#calc-down', root).value, rate: $('#calc-rate', root).value, years: $('#calc-term', root).value });
      try {
        const res = await fetch('api/mortgage?' + qs);
        const m = await res.json();
        if (mine !== seq) return;           // пришёл устаревший ответ
        if (!res.ok) throw new Error(m.error);
        fill(m); setSource('Расчёт выполнен на сервере (Go).');
      } catch (e) { setSource('Расчёт выполнен в браузере.'); }
    }
    function update() {
      fill(calcLocal());
      clearTimeout(timer); timer = setTimeout(fromServer, 150);
    }
    const root = h('section', { class: 'panel calc', 'aria-labelledby': 'calc-title' },
      h('h2', { id: 'calc-title', text: 'Ипотечный калькулятор' }),
      h('p', { class: 'muted', text: `Стоимость объекта: ${D.formatPrice(p.price)}. Расчёт ориентировочный — точные условия назовёт банк.` }),
      h('div', { class: 'calc-grid' }, h('div', { class: 'calc-controls' }, down, rate, term), result),
      h('p', { class: 'hint', id: 'calc-source' }),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', type: 'button', 'data-open-request': '', 'data-property-id': p.id, 'data-topic': 'Ипотека', text: 'Получить расчёт от менеджера' })));
    root.addEventListener('input', update);
    queueMicrotask(update);
    return root;
  }

  /* ===== Главная ===== */
  async function initHome() {
    const all = await loadProperties();
    renderGrid($('#popular-grid'), all.filter(p => p.popular).slice(0, 6));
    renderRecent(all);
    // textContent — безопасный вывод учебного сообщения (ПР 12)
    const msg = $('#js-status');
    if (msg) msg.textContent = `В базе сейчас ${all.length} объектов — от ${D.formatPrice(Math.min(...all.map(p => p.price)))}.`;
    D.runConsoleDemo();
  }

  /* ===== Категории ===== */
  async function initCategory() {
    const all = await loadProperties();
    $$('[data-cat-count]').forEach(el => {
      const n = all.filter(p => p.category === el.dataset.catCount).length;
      el.textContent = n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'объект' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'объекта' : 'объектов'));
    });
  }

  /* ===== Каталог ===== */
  async function initCatalog() {
    const all = await loadProperties();
    const form = $('#filters'), grid = $('#catalog-grid'), count = $('#result-count'), empty = $('#catalog-empty');
    const params = new URLSearchParams(location.search);
    ['q', 'cat', 'rooms', 'max', 'sort'].forEach(k => { if (params.has(k) && form.elements[k]) form.elements[k].value = params.get(k); });

    function apply() {
      const f = Object.fromEntries(new FormData(form).entries());
      const q = (f.q || '').trim().toLowerCase();
      let list = all.filter(p =>
        (!f.cat || p.category === f.cat) &&
        (!f.max || p.price <= Number(f.max)) &&
        (!f.rooms || (f.rooms === '4' ? p.rooms >= 4 : p.rooms === Number(f.rooms))) &&
        (!q || (p.title + ' ' + p.district + ' ' + p.address).toLowerCase().includes(q)));
      const sorters = { 'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price, 'area-desc': (a, b) => b.area - a.area };
      if (sorters[f.sort]) list = list.slice().sort(sorters[f.sort]);
      renderGrid(grid, list);
      empty.hidden = list.length > 0;
      count.textContent = list.length ? `Найдено объектов: ${list.length}` : 'Ничего не найдено';
      const next = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
      history.replaceState(null, '', next.toString() ? '?' + next : location.pathname);
    }
    renderRecent(all);
    form.addEventListener('input', apply);
    form.addEventListener('submit', e => { e.preventDefault(); apply(); });
    form.addEventListener('reset', () => setTimeout(apply));
    apply();
  }

  /* ===== Страница объекта ===== */
  async function initProduct() {
    const all = await loadProperties();
    const id = new URLSearchParams(location.search).get('id');
    const p = all.find(x => x.id === id);
    const host = $('#product'), missing = $('#product-missing');
    if (!p) { host.hidden = true; missing.hidden = false; document.title = 'Объект не найден — Квадрат'; return; }

    const desc = `${p.title}: ${D.makeShortDescription(p)}. ${D.formatPrice(p.price)}.`;
    document.title = `${p.title} — Квадрат`;
    const setMeta = (sel, val) => { const m = $(sel); if (m) m.setAttribute('content', val); };
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:title"]', document.title);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:image"]', new URL(`images/${p.image}-800.webp`, location.href).href);
    const canon = $('link[rel="canonical"]'); if (canon) canon.href = new URL(`product.html?id=${p.id}`, canon.href).href;
    const ld = h('script', { type: 'application/ld+json' });
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: p.description,
      image: new URL(`images/${p.image}-800.webp`, location.href).href,
      offers: { '@type': 'Offer', priceCurrency: 'RUB', price: p.price, availability: 'https://schema.org/InStock' }
    });
    document.head.append(ld);

    $('#crumb-current').textContent = p.title;
    const status = D.getStatus(p);
    const row = (k, v) => h('tr', {}, h('th', { scope: 'row', text: k }), h('td', { text: v }));
    const specs = [
      row('Тип', D.CATEGORIES[p.category]), row('Район', p.district), row('Адрес', p.address),
      row('Площадь', p.area + ' м²'), row('Комнат', p.rooms === 0 ? 'Студия / свободная планировка' : String(p.rooms)),
      row('Этаж', p.category === 'house' ? 'Этажей: ' + p.floors : p.floor + ' из ' + p.floors),
      row('Год', String(p.year)), row('Цена за м²', D.formatPrice(p.pricePerSqm || D.pricePerSqm(p)))
    ];
    const gal = buildGallery(p, '(min-width: 900px) 55vw, 100vw', { eager: true });
    const thumbs = h('div', { class: 'g-thumbs', role: 'group', 'aria-label': 'Миниатюры фото' }, galleryOf(p).map((n, i) =>
      h('button', { class: 'g-thumb', type: 'button', 'aria-label': `Показать фото ${i + 1}`, onclick: () => gal.goTo(i) },
        h('img', { src: `images/${n}-480.webp`, alt: '', width: 88, height: 62, loading: 'lazy' }))));
    gal.addEventListener('g:change', e => Array.from(thumbs.children).forEach((t, k) => t.setAttribute('aria-current', String(k === e.detail))));
    gal.dispatchEvent(new CustomEvent('g:change', { detail: 0 }));
    host.replaceChildren(
      h('div', { class: 'product-layout' },
        h('div', {}, h('div', { class: 'product-media' }, gal,
          status ? h('span', { class: 'badge badge-' + status.kind, text: status.text }) : null), thumbs),
        h('div', {},
          h('h1', { text: p.title }),
          h('p', { class: 'muted', text: `${p.district} · ${p.address}` }),
          h('p', { class: 'product-price' }, D.formatPrice(p.price), p.oldPrice > p.price ? h('span', { class: 'price-old', style: 'font-size:1rem;margin-left:.6rem', text: D.formatPrice(p.oldPrice) }) : null),
          p.oldPrice > p.price ? h('p', { class: 'savings', text: `Выгода ${D.formatPrice(p.savings || (p.oldPrice - p.price))} (−${p.discount || D.calcDiscount(p.price, p.oldPrice)}%)` }) : null,
          h('p', { text: p.description }),
          h('ul', { class: 'chips', 'aria-label': 'Особенности' }, p.features.map(f => h('li', { text: f }))),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn', type: 'button', 'data-open-request': '', 'data-property-id': p.id, 'data-topic': 'Просмотр объекта', text: 'Записаться на просмотр' }),
            h('button', { class: 'fav-btn fav-inline', type: 'button', 'data-fav': p.id, 'data-title': p.title, 'data-label': 'В избранное', 'aria-pressed': 'false', 'aria-label': 'Добавить в избранное: ' + p.title, text: '♡ В избранное' })))),
      h('h2', { style: 'margin-top:2rem', text: 'Характеристики' }),
      h('div', { class: 'table-wrap' }, h('table', { class: 'specs' }, h('caption', { class: 'visually-hidden', text: 'Характеристики объекта' }), h('tbody', {}, specs))),
      buildMortgage(p));
    pushRecent(p.id);
    window.KV.syncFavButtons();

    const similar = all.filter(x => x.category === p.category && x.id !== p.id).slice(0, 3);
    const simHost = $('#similar-grid');
    if (similar.length) { renderGrid(simHost, similar); } else { $('#similar').hidden = true; }
  }

  const pages = { home: initHome, catalog: initCatalog, category: initCategory, product: initProduct };
  if (pages[page]) pages[page]();
})();
