'use strict';
(() => {
  const D = window.KV_DATA;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* хранилище недоступно */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  // создание DOM-элементов без innerHTML (безопасно: только textContent)
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === false || v == null) return;
      if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    children.flat().forEach(c => c != null && el.append(c));
    return el;
  }

  /* ===== Уведомления ===== */
  let toastRegion;
  function toast(message, link) {
    if (!toastRegion) {
      toastRegion = h('div', { class: 'toast-region', role: 'status', 'aria-live': 'polite' });
      document.body.append(toastRegion);
    }
    const t = h('div', { class: 'toast' }, message, link ? [' ', h('a', { href: link.href, text: link.text })] : null);
    toastRegion.append(t);
    setTimeout(() => t.remove(), 5000);
  }

  /* ===== Тема: светлая/тёмная. Анимация переключения: 'wipe' (косая шторка) | 'fade' (затухание) | 'circle' (круг от кнопки) ===== */
  const THEME_ANIM = 'wipe';
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('kv-theme', theme); } catch (e) { /* ignore */ }
    $$('.theme-toggle').forEach(b => {
      b.setAttribute('aria-pressed', String(theme === 'dark'));
      b.setAttribute('aria-label', theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
    });
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d1117' : '#1f5fd6');
  }
  function initTheme() {
    applyTheme(document.documentElement.dataset.theme || 'light');
    $$('.theme-toggle').forEach(btn => btn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      if (!document.startViewTransition || reduceMotion) { applyTheme(next); return; }
      const vt = document.startViewTransition(() => applyTheme(next));
      const root = document.documentElement, pseudo = '::view-transition-new(root)';
      vt.ready.then(() => {
        if (THEME_ANIM === 'fade') {
          root.animate({ opacity: [0, 1] }, { duration: 500, easing: 'ease', pseudoElement: pseudo });
        } else if (THEME_ANIM === 'circle') {
          const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
          const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
          root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'ease-in-out', pseudoElement: pseudo });
        } else {
          // косая шторка слева направо
          const w = innerWidth, s = Math.min(260, w * .3);
          root.animate({ clipPath: [
            `polygon(0px 0px, 0px 0px, ${-s}px 100%, 0px 100%)`,
            `polygon(0px 0px, ${w + s}px 0px, ${w}px 100%, 0px 100%)`] },
          { duration: 750, easing: 'cubic-bezier(.65, 0, .35, 1)', pseudoElement: pseudo });
        }
      }).catch(() => {});
    }));
  }

  /* ===== Мобильное меню ===== */
  function initNav() {
    const header = $('.site-header'), burger = $('.burger');
    if (!burger) return;
    const set = open => {
      header.classList.toggle('nav-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    };
    burger.addEventListener('click', () => set(!header.classList.contains('nav-open')));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    window.matchMedia('(min-width: 900px)').addEventListener('change', () => set(false));
  }

  /* ===== Эффект 1: бегущие цифры ===== */
  function initCounters() {
    const nodes = $$('[data-count]');
    if (!nodes.length) return;
    const run = el => {
      const target = Number(el.dataset.count), suffix = el.dataset.suffix || '';
      if (reduceMotion) { el.textContent = target.toLocaleString('ru-RU') + suffix; return; }
      const dur = 1800, t0 = performance.now();
      const tick = now => {
        const p = Math.min((now - t0) / dur, 1), eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased).toLocaleString('ru-RU') + suffix;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!('IntersectionObserver' in window)) { nodes.forEach(run); return; }
    nodes.forEach(n => { n.textContent = '0' + (n.dataset.suffix || ''); });
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { run(e.target); io.unobserve(e.target); }
    }), { threshold: .4 });
    nodes.forEach(n => io.observe(n));
  }

  function initReveal() {
    const items = $$('.reveal');
    if (!('IntersectionObserver' in window) || reduceMotion) { items.forEach(i => i.classList.add('is-visible')); return; }
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
    }), { threshold: .12 });
    items.forEach(i => io.observe(i));
  }

  /* ===== Слой данных: сервер на Go или localStorage (для GitHub Pages) ===== */
  const App = { server: false, user: null };
  const hashText = async text => {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kv:' + text));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let x = 5381; for (const ch of text) x = ((x << 5) + x + ch.charCodeAt(0)) | 0; return String(x);
  };
  async function http(path, opts = {}) {
    const token = store.get('kv-token', null);
    const res = await fetch('api/' + path, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
    return data;
  }
  const localUsers = () => store.get('kv-users', {});
  const publicUser = u => ({ name: u.name, email: u.email, favorites: u.favorites || [] });

  const Api = {
    async detect() {
      try { const r = await fetch('api/health', { cache: 'no-store' }); const j = await r.json(); App.server = j.ok === true; }
      catch (e) { App.server = false; }
    },
    async me() {
      if (App.server) {
        if (!store.get('kv-token', null)) return null;
        try { return (await http('me')).user; } catch (e) { store.del('kv-token'); return null; }
      }
      const email = store.get('kv-session', null), u = email && localUsers()[email];
      return u ? publicUser(u) : null;
    },
    async register({ name, email, password }) {
      if (App.server) { const r = await http('register', { method: 'POST', body: { name, email, password } }); store.set('kv-token', r.token); return r.user; }
      const users = localUsers(); email = email.toLowerCase();
      if (users[email]) throw new Error('Пользователь с таким e-mail уже есть');
      users[email] = { name, email, pass: await hashText(password), favorites: [], requests: [] };
      store.set('kv-users', users); store.set('kv-session', email); return publicUser(users[email]);
    },
    async login({ email, password }) {
      if (App.server) { const r = await http('login', { method: 'POST', body: { email, password } }); store.set('kv-token', r.token); return r.user; }
      const users = localUsers(), u = users[email.toLowerCase()];
      if (!u || u.pass !== await hashText(password)) throw new Error('Неверный e-mail или пароль');
      store.set('kv-session', u.email); return publicUser(u);
    },
    async logout() {
      if (App.server) { try { await http('logout', { method: 'POST' }); } catch (e) { /* ignore */ } store.del('kv-token'); }
      else store.del('kv-session');
    },
    async toggleFavorite(id) {
      if (App.server) return (await http('favorites/' + encodeURIComponent(id), { method: 'POST' })).favorites;
      const users = localUsers(), u = users[App.user.email], i = u.favorites.indexOf(id);
      if (i >= 0) u.favorites.splice(i, 1); else u.favorites.push(id);
      store.set('kv-users', users); return u.favorites;
    },
    async addRequest(data) {
      if (App.server) return http('requests', { method: 'POST', body: data });
      const entry = Object.assign({ id: String(Date.now()), status: 'new', createdAt: new Date().toISOString() }, data);
      if (App.user) {
        const users = localUsers(); users[App.user.email].requests.push(entry); store.set('kv-users', users);
      } else { store.set('kv-requests', store.get('kv-requests', []).concat(entry)); }
      return { ok: true };
    },
    async cancelRequest(id) {
      if (App.server) return (await http('requests/' + encodeURIComponent(id) + '/cancel', { method: 'POST' })).request;
      const users = localUsers(), u = App.user && users[App.user.email];
      const r = u && (u.requests || []).find(x => String(x.id) === String(id));
      if (!r) throw new Error('Заявка не найдена');
      if (r.status === 'cancelled') throw new Error('Заявка уже отменена');
      r.status = 'cancelled'; r.cancelledAt = new Date().toISOString();
      store.set('kv-users', users); return r;
    },
    async myRequests() {
      if (App.server) return (await http('my-requests')).requests || [];
      return App.user ? (localUsers()[App.user.email].requests || []) : [];
    },
    async listReviews() {
      if (App.server) return (await http('reviews')).reviews || [];
      return D.REVIEWS.concat(store.get('kv-reviews', []));
    },
    async addReview(data) {
      if (App.server) return (await http('reviews', { method: 'POST', body: data })).review;
      const entry = Object.assign({ id: 'r-' + Date.now(), createdAt: new Date().toISOString().slice(0, 10) }, data);
      store.set('kv-reviews', store.get('kv-reviews', []).concat(entry));
      return entry;
    }
  };

  const ready = (async () => {
    await Api.detect();
    App.user = await Api.me();
    updateAccountLinks();
    if (App.user) $$('form [name=name], form [name=email]').forEach(el => { if (!el.value && el.closest('[id$="-form-host"], dialog')) el.value = el.name === 'name' ? App.user.name : App.user.email; });
    return App;
  })();

  function updateAccountLinks() {
    const on = !!App.user;
    $$('.account-link').forEach(a => {
      const letter = $('.acc-letter', a), icon = $('.acc-icon', a);
      if (letter) { letter.hidden = !on; letter.textContent = on ? App.user.name.trim().charAt(0).toUpperCase() : ''; }
      if (icon) icon.toggleAttribute('hidden', on);
      a.classList.toggle('is-user', on);
      const label = on ? 'Личный кабинет: ' + App.user.name : 'Личный кабинет';
      a.setAttribute('aria-label', label); a.title = label;
    });
  }

  /* ===== Избранное (только внутри личного кабинета) ===== */
  function syncFavButtons() {
    const favs = (App.user && App.user.favorites) || [];
    $$('.fav-btn').forEach(b => {
      const on = favs.includes(b.dataset.fav);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', (on ? 'Убрать из избранного: ' : 'Добавить в избранное: ') + (b.dataset.title || ''));
      const lbl = b.dataset.label ? ' ' + (on ? 'В избранном' : b.dataset.label) : '';
      b.textContent = (on ? '♥' : '♡') + lbl;
    });
  }
  document.addEventListener('click', async e => {
    const btn = e.target.closest('.fav-btn');
    if (!btn) return;
    await ready;
    if (!App.user) { toast('Чтобы сохранять избранное, войдите в личный кабинет.', { href: 'account.html', text: 'Войти' }); return; }
    try {
      App.user.favorites = await Api.toggleFavorite(btn.dataset.fav);
      syncFavButtons();
      document.dispatchEvent(new CustomEvent('kv:favchange'));
    } catch (err) { toast(err.message); }
  });

  /* ===== Форма заявки (общая для страницы и окна) ===== */
  const TOPICS = ['Покупка', 'Продажа', 'Ипотека', 'Просмотр объекта', 'Консультация'];
  const PHONE_RE = /^\+?[78][\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  // Маска телефона: 71234567890 / 81234567890 / 1234567890 -> +7 123 456 78 90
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
  function attachPhoneMask(el) {
    el.setAttribute('maxlength', '18');
    // Backspace через пробел: перескакиваем разделитель, чтобы удалялась цифра
    el.addEventListener('keydown', e => {
      if (e.key !== 'Backspace' || el.selectionStart !== el.selectionEnd) return;
      let pos = el.selectionStart;
      while (pos > 0 && /\D/.test(el.value[pos - 1])) pos--;
      if (pos !== el.selectionStart) el.setSelectionRange(pos, pos);
    });
    el.addEventListener('input', () => {
      const raw = el.value, caret = el.selectionStart, atEnd = caret >= raw.length;
      const before = raw.slice(0, caret).replace(/\D/g, '').length;
      const d = phoneDigits(raw), prefixAdded = /\d/.test(raw) && !/^\D*[78]/.test(raw) ? 1 : 0;
      el.value = phoneFormat(d);
      if (atEnd) return;
      let k = Math.min(before + prefixAdded, d.length), pos = 0;
      for (; pos < el.value.length && k > 0; pos++) if (/\d/.test(el.value[pos])) k--;
      el.setSelectionRange(pos, pos);
    });
  }

  function buildRequestForm(prefix, preset = {}) {
    const today = new Date().toISOString().slice(0, 10);
    const field = (id, label, control, hint, full) => {
      const wrap = h('div', { class: 'field' + (full ? ' full' : '') },
        h('label', { for: prefix + id, text: label }), control,
        hint ? h('span', { class: 'hint', id: prefix + id + '-hint', text: hint }) : null,
        h('span', { class: 'field-error', id: prefix + id + '-err' }));
      const desc = [hint ? prefix + id + '-hint' : null, prefix + id + '-err'].filter(Boolean).join(' ');
      control.setAttribute('aria-describedby', desc);
      return wrap;
    };
    const topic = h('select', { id: prefix + 'topic', name: 'topic', required: true },
      h('option', { value: '', text: 'Выберите тему' }), TOPICS.map(t => h('option', { value: t, text: t })));
    const prop = h('select', { id: prefix + 'property', name: 'property' },
      h('option', { value: '', text: 'Не выбран' }), D.PROPERTIES.map(p => h('option', { value: p.id, text: p.title })));
    if (preset.property) prop.value = preset.property;
    if (preset.topic) topic.value = preset.topic;
    const consent = h('input', { type: 'checkbox', id: prefix + 'consent', name: 'consent', required: true, 'aria-describedby': prefix + 'consent-err' });
    const status = h('div', { class: 'form-status', role: 'status', 'aria-live': 'polite' });

    const form = h('form', { novalidate: true, 'aria-label': 'Заявка на консультацию' },
      h('div', { class: 'form-grid' },
        field('name', 'Имя', h('input', { id: prefix + 'name', name: 'name', type: 'text', autocomplete: 'name', required: true, minlength: 2 })),
        field('email', 'E-mail', h('input', { id: prefix + 'email', name: 'email', type: 'email', autocomplete: 'email', required: true })),
        field('phone', 'Телефон', h('input', { id: prefix + 'phone', name: 'phone', type: 'tel', autocomplete: 'tel', required: true, inputmode: 'tel', placeholder: '+7 900 000 00 00' }), 'Вводите только цифры — формат подставится сам'),
        field('date', 'Удобная дата связи', h('input', { id: prefix + 'date', name: 'date', type: 'date', min: today })),
        field('topic', 'Тема заявки', topic),
        field('property', 'Объект (по желанию)', prop),
        field('comment', 'Комментарий', h('textarea', { id: prefix + 'comment', name: 'comment', maxlength: 500 }), null, true)),
      h('div', { class: 'check' }, consent, h('label', { for: prefix + 'consent', text: 'Я согласен на обработку персональных данных' })),
      h('span', { class: 'field-error', id: prefix + 'consent-err' }),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', type: 'submit', text: 'Отправить заявку' })),
      status);

    if (App.user) {
      $('[name=name]', form).value = App.user.name;
      $('[name=email]', form).value = App.user.email;
    }
    attachPhoneMask($('[name=phone]', form));
    const validators = {
      name: v => v.trim().length >= 2 || 'Введите имя (минимум 2 символа)',
      email: v => EMAIL_RE.test(v.trim()) || 'Введите корректный e-mail',
      phone: v => PHONE_RE.test(v.trim()) || 'Введите полный номер: +7 900 000 00 00',
      topic: v => !!v || 'Выберите тему заявки',
      consent: (v, el) => el.checked || 'Нужно согласие на обработку данных'
    };
    const check = el => {
      const rule = validators[el.name]; if (!rule) return true;
      const res = rule(el.value, el), err = $('#' + el.id + '-err', form) || $('#' + el.id + '-err');
      const ok = res === true;
      el.setAttribute('aria-invalid', String(!ok));
      if (err) err.textContent = ok ? '' : res;
      return ok;
    };
    $$('input, select', form).forEach(el => el.addEventListener('blur', () => check(el)));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      status.className = 'form-status'; status.textContent = '';
      const bad = $$('input, select, textarea', form).filter(el => !check(el));
      if (bad.length) { bad[0].focus(); status.className = 'form-status err'; status.textContent = 'Проверьте поля формы: есть ошибки.'; return; }
      const data = Object.fromEntries(new FormData(form).entries()); data.consent = true;
      const btn = $('button[type=submit]', form); btn.disabled = true;
      try {
        await Api.addRequest(data);
        status.className = 'form-status ok'; status.textContent = 'Спасибо! Заявка отправлена, менеджер свяжется с вами.';
        form.reset(); $$('[aria-invalid]', form).forEach(el => el.removeAttribute('aria-invalid'));
        document.dispatchEvent(new CustomEvent('kv:requestsent'));
      } catch (err) {
        status.className = 'form-status err'; status.textContent = err.message || 'Не удалось отправить заявку.';
      } finally { btn.disabled = false; }
    });
    return form;
  }

  let dialog;
  function openRequestDialog(preset) {
    if (!dialog) {
      dialog = h('dialog', { 'aria-labelledby': 'dlg-title' });
      document.body.append(dialog);
      dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    }
    dialog.replaceChildren(
      h('div', { class: 'dialog-head' },
        h('h2', { id: 'dlg-title', text: 'Оформление заявки' }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Закрыть окно', text: '×', onclick: () => dialog.close() })),
      h('div', { class: 'dialog-body' }, buildRequestForm('dlg-', preset)));
    dialog.showModal();
  }
  document.addEventListener('click', e => {
    const opener = e.target.closest('[data-open-request]');
    if (!opener) return;
    openRequestDialog({ property: opener.dataset.propertyId || '', topic: opener.dataset.topic || '' });
  });
  const host = $('#order-form-host');
  if (host) host.replaceChildren(buildRequestForm('ord-'));
  const contactHost = $('#contact-form-host');
  if (contactHost) contactHost.replaceChildren(buildRequestForm('ct-', { topic: 'Консультация' }));

  /* ===== Чат поддержки (слева внизу) ===== */
  const BOT = [
    [/ипотек|кредит/i, 'Работаем с ведущими банками, ставки от 6% по программам для новостроек. Оставьте заявку — рассчитаем платёж и подадим документы.'],
    [/цен|стоим|сколько/i, 'Цены указаны в карточках объектов. Отфильтровать по бюджету можно на странице «Каталог».'],
    [/просмотр|посмотр|показ/i, 'Организуем просмотр в удобное время, обычно в течение 1–2 дней. Нажмите «Оставить заявку» на нужном объекте.'],
    [/документ|сделк|юрист|провер/i, 'Юристы проверяют историю объекта и сопровождают сделку: от аванса до регистрации в Росреестре.'],
    [/адрес|офис|контакт|телефон|где/i, 'Наш офис: Москва, Пресненская наб., 12. Телефон: +7 (495) 000-00-00, пн–пт 9:00–18:00.'],
    [/привет|здравствуй|добрый/i, 'Здравствуйте! Подскажем по объектам, ипотеке и просмотрам. Что вас интересует?'],
    [/оператор|человек|менеджер/i, 'Передадим вопрос менеджеру. Оставьте заявку на странице «Заявка» — ответим в рабочее время.']
  ];
  const QUICK = ['Ипотека', 'Записаться на просмотр', 'Контакты офиса'];

  function initChat() {
    const fab = h('button', { class: 'chat-fab', type: 'button', 'aria-label': 'Открыть чат с поддержкой', 'aria-expanded': 'false', 'aria-controls': 'chat-panel', text: '💬' });
    const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Сообщения чата' });
    const input = h('input', { type: 'text', id: 'chat-input', 'aria-label': 'Ваше сообщение', placeholder: 'Напишите сообщение…', autocomplete: 'off', maxlength: 300 });
    const form = h('form', { class: 'chat-form' }, input, h('button', { class: 'btn btn-sm', type: 'submit', text: 'Отправить' }));
    const quick = h('div', { class: 'chat-quick' }, QUICK.map(q => h('button', { class: 'chip-btn', type: 'button', text: q, onclick: () => send(q) })));
    const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Закрыть чат', text: '×' });
    const panel = h('section', { class: 'chat-panel', id: 'chat-panel', role: 'dialog', 'aria-label': 'Чат с поддержкой' },
      h('div', { class: 'chat-head' }, h('div', {}, h('strong', { text: 'Поддержка «Квадрат»' }), h('small', { text: 'Обычно отвечаем сразу' })), closeBtn),
      log, quick, form);
    document.body.append(panel, fab);

    let history = store.get('kv-chat', []);
    const add = (text, me) => { log.append(h('div', { class: 'msg' + (me ? ' me' : ''), text })); log.scrollTop = log.scrollHeight; };
    const save = (text, me) => { history.push({ text, me }); history = history.slice(-30); store.set('kv-chat', history); };
    if (!history.length) history = [{ text: 'Здравствуйте! Я помощник «Квадрата». Чем могу помочь?', me: false }];
    history.forEach(m => add(m.text, m.me));

    function send(text) {
      text = text.trim(); if (!text) return;
      add(text, true); save(text, true);
      const hit = BOT.find(([re]) => re.test(text));
      const answer = hit ? hit[1] : 'Уточните, пожалуйста: вас интересует покупка, продажа, ипотека или просмотр? Либо оставьте заявку — менеджер перезвонит.';
      setTimeout(() => { add(answer, false); save(answer, false); }, reduceMotion ? 0 : 700);
    }
    const toggle = open => {
      panel.classList.toggle('open', open);
      fab.setAttribute('aria-expanded', String(open));
      fab.setAttribute('aria-label', open ? 'Закрыть чат с поддержкой' : 'Открыть чат с поддержкой');
      if (open) { input.focus(); log.scrollTop = log.scrollHeight; } 
    };
    fab.addEventListener('click', () => toggle(!panel.classList.contains('open')));
    closeBtn.addEventListener('click', () => { toggle(false); fab.focus(); });
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { toggle(false); fab.focus(); } });
    form.addEventListener('submit', e => { e.preventDefault(); send(input.value); input.value = ''; });
  }

  /* ===== Кнопка «Наверх»: кольцо показывает, сколько страницы прокручено ===== */
  function initToTop() {
    const NS = 'http://www.w3.org/2000/svg', R = 20, C = 2 * Math.PI * R;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 48 48'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    const mk = (tag, attrs) => { const el = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); return el; };
    const track = mk('circle', { class: 'tt-track', cx: 24, cy: 24, r: R });
    const ring = mk('circle', { class: 'tt-ring', cx: 24, cy: 24, r: R, 'stroke-dasharray': C, 'stroke-dashoffset': C });
    const arrow = mk('path', { class: 'tt-arrow', d: 'M24 32V17M17 23l7-7 7 7' });
    svg.append(track, ring, arrow);
    const btn = h('button', { class: 'to-top-fab', type: 'button', 'aria-label': 'Наверх', title: 'Наверх' });
    btn.append(svg);
    document.body.append(btn);
    let ticking = false;
    const update = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight, y = window.scrollY;
      ring.setAttribute('stroke-dashoffset', String(C * (1 - (max > 0 ? Math.min(y / max, 1) : 0))));
      btn.classList.toggle('show', y > 480);
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      const skip = $('.skip-link'); if (skip) { skip.focus({ preventScroll: true }); skip.blur(); }
    });
    update();
  }

  /* ===== Запуск ===== */
  document.addEventListener('DOMContentLoaded', () => {
    initTheme(); initNav(); initCounters(); initReveal(); initChat(); initToTop();
    ready.then(syncFavButtons);
  });

  window.KV = { $, $$, h, store, toast, Api, App, ready, syncFavButtons, openRequestDialog, updateAccountLinks };
})();
