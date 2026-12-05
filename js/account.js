'use strict';
(() => {
  if (document.body.dataset.page !== 'account') return;
  const D = window.KV_DATA, { $, $$, h, Api, App, ready, toast } = window.KV;
  const root = $('#account-root');

  let showCurrent = null;
  document.addEventListener('kv:favchange', () => { if (showCurrent && showCurrent.key === 'favorites') showCurrent.show('favorites'); });
  document.addEventListener('kv:requestsent', () => { if (showCurrent && showCurrent.key === 'requests') showCurrent.show('requests'); });

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function authField(id, label, type, attrs = {}) {
    return h('div', { class: 'field' },
      h('label', { for: id, text: label }),
      h('input', Object.assign({ id, name: id.replace(/^(login|reg)-/, ''), type, required: true, 'aria-describedby': id + '-err' }, attrs)),
      h('span', { class: 'field-error', id: id + '-err' }));
  }

  function authForm(kind) {
    const isReg = kind === 'reg';
    const status = h('div', { class: 'form-status', role: 'status', 'aria-live': 'polite' });
    const form = h('form', { novalidate: true, class: 'panel', 'aria-labelledby': kind + '-title' },
      h('h2', { id: kind + '-title', text: isReg ? 'Регистрация' : 'Вход' }),
      isReg ? authField('reg-name', 'Имя', 'text', { autocomplete: 'name', minlength: 2 }) : null,
      authField(kind + '-email', 'E-mail', 'email', { autocomplete: 'email' }),
      authField(kind + '-password', 'Пароль', 'password', { autocomplete: isReg ? 'new-password' : 'current-password', minlength: 6 }),
      isReg ? h('p', { class: 'hint', text: 'Минимум 6 символов.' }) : null,
      h('button', { class: 'btn btn-block', type: 'submit', text: isReg ? 'Создать аккаунт' : 'Войти' }),
      status);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      status.className = 'form-status'; status.textContent = '';
      const get = n => $(`[name=${n}]`, form), val = n => (get(n) ? get(n).value.trim() : '');
      const errs = [];
      const mark = (n, msg) => { const el = get(n); if (!el) return; el.setAttribute('aria-invalid', String(!!msg)); $('#' + el.id + '-err', form).textContent = msg || ''; if (msg) errs.push(el); };
      if (isReg) mark('name', val('name').length >= 2 ? '' : 'Введите имя');
      mark('email', EMAIL_RE.test(val('email')) ? '' : 'Введите корректный e-mail');
      mark('password', get('password').value.length >= 6 ? '' : 'Пароль не короче 6 символов');
      if (errs.length) { errs[0].focus(); return; }
      try {
        App.user = await (isReg
          ? Api.register({ name: val('name'), email: val('email'), password: get('password').value })
          : Api.login({ email: val('email'), password: get('password').value }));
        toast('Добро пожаловать, ' + App.user.name + '!');
        render();
      } catch (err) { status.className = 'form-status err'; status.textContent = err.message; }
    });
    return form;
  }

  function renderGuest() {
    root.replaceChildren(
      h('p', { class: 'muted', text: 'Войдите или зарегистрируйтесь, чтобы сохранять избранные объекты и следить за заявками.' }),
      h('div', { class: 'auth-grid' }, authForm('login'), authForm('reg')),
      App.server ? null : h('p', { class: 'hint', style: 'margin-top:1rem', text: 'Режим без сервера: данные хранятся только в вашем браузере.' }));
  }

  async function favoritesPanel() {
    const wrap = h('div', {});
    const favs = App.user.favorites || [];
    let all = D.PROPERTIES;
    try { const r = await fetch('api/properties'); const j = await r.json(); if (Array.isArray(j.properties)) all = j.properties; } catch (e) { /* локальные данные */ }
    const items = all.filter(p => favs.includes(p.id));
    if (!items.length) {
      wrap.append(h('div', { class: 'empty' }, h('p', { text: 'В избранном пока пусто. Нажмите ♡ на карточке объекта.' }), h('a', { class: 'btn', href: 'catalog.html', text: 'Перейти в каталог' })));
    } else {
      const grid = h('div', { class: 'grid' }, items.map(window.KV.createCard));
      wrap.append(h('p', { class: 'muted', text: `Сохранено объектов: ${items.length}` }), grid);
    }
    return wrap;
  }

  const fmtDT = iso => iso ? new Date(iso).toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' }) : '—';
  let openRequestId = null;

  function requestItem(r) {
    const prop = D.PROPERTIES.find(p => p.id === r.property);
    const cancelled = r.status === 'cancelled';
    const row = (k, v) => h('tr', {}, h('th', { scope: 'row', text: k }), v instanceof Node ? h('td', {}, v) : h('td', { text: v || '—' }));
    const status = h('span', { class: 'req-status ' + (cancelled ? 'is-cancelled' : 'is-new'), text: cancelled ? 'Отменена' : 'Принята в работу' });

    // отмена в два шага, без confirm(): сначала просим подтверждение прямо в карточке
    const actions = h('div', { class: 'btn-row req-actions' });
    const showAsk = () => {
      const msg = h('span', { class: 'req-ask', role: 'alert', text: 'Отменить заявку? Это действие нельзя вернуть.' });
      const yes = h('button', { class: 'btn btn-sm btn-danger', type: 'button', text: 'Да, отменить' });
      const no = h('button', { class: 'btn btn-sm btn-outline', type: 'button', text: 'Нет, оставить', onclick: showIdle });
      yes.addEventListener('click', async () => {
        yes.disabled = no.disabled = true;
        try {
          await Api.cancelRequest(r.id);
          openRequestId = String(r.id);
          toast('Заявка отменена.');
          if (showCurrent) showCurrent.show('requests');
        } catch (err) { toast(err.message); yes.disabled = no.disabled = false; }
      });
      actions.replaceChildren(msg, yes, no); yes.focus();
    };
    const showIdle = () => actions.replaceChildren(h('button', { class: 'btn btn-sm btn-outline btn-danger-outline', type: 'button', text: 'Отменить заявку', onclick: showAsk }));
    if (cancelled) actions.append(h('span', { class: 'muted', text: 'Отменена: ' + fmtDT(r.cancelledAt) })); else showIdle();

    const details = h('details', { class: 'req-item' + (cancelled ? ' is-cancelled' : '') },
      h('summary', {},
        h('span', { class: 'req-title' }, h('strong', { text: r.topic || 'Заявка' }), prop ? h('span', { class: 'muted', text: ' · ' + prop.title }) : null),
        h('span', { class: 'req-meta' }, status, h('small', { text: fmtDT(r.createdAt) }))),
      h('div', { class: 'table-wrap req-details' }, h('table', { class: 'specs' }, h('tbody', {},
        row('Номер', '№ ' + String(r.id).slice(-6)),
        row('Статус', status.cloneNode(true)),
        row('Создана', fmtDT(r.createdAt)),
        row('Тема', r.topic),
        row('Объект', prop ? h('a', { href: 'product.html?id=' + encodeURIComponent(prop.id), text: prop.title }) : 'Не выбран'),
        row('Удобная дата связи', r.date ? new Date(r.date + 'T00:00:00').toLocaleDateString('ru-RU', { dateStyle: 'long' }) : ''),
        row('Имя', r.name), row('Телефон', r.phone), row('E-mail', r.email),
        row('Комментарий', r.comment)))),
      actions);
    if (String(r.id) === openRequestId) details.open = true;
    return details;
  }

  async function requestsPanel() {
    const list = await Api.myRequests();
    if (!list.length) return h('div', { class: 'empty' }, h('p', { text: 'Заявок пока нет.' }), h('a', { class: 'btn', href: 'order.html', text: 'Оставить заявку' }));
    const active = list.filter(r => r.status !== 'cancelled').length;
    return h('div', {}, h('p', { class: 'muted', text: `Всего заявок: ${list.length}, активных: ${active}. Нажмите на заявку, чтобы увидеть подробности.` }),
      list.slice().reverse().map(requestItem));
  }

  function profilePanel() {
    const out = h('button', { class: 'btn btn-outline', type: 'button', text: 'Выйти из аккаунта' });
    out.addEventListener('click', async () => { await Api.logout(); App.user = null; window.KV.syncFavButtons(); toast('Вы вышли из аккаунта.'); render(); });
    return h('div', { class: 'panel narrow' },
      h('h2', { text: 'Профиль' }),
      h('table', {}, h('tbody', {},
        h('tr', {}, h('th', { scope: 'row', text: 'Имя' }), h('td', { text: App.user.name })),
        h('tr', {}, h('th', { scope: 'row', text: 'E-mail' }), h('td', { text: App.user.email })),
        h('tr', {}, h('th', { scope: 'row', text: 'В избранном' }), h('td', { text: String((App.user.favorites || []).length) })))),
      h('div', { class: 'btn-row' }, out));
  }

  async function renderUser() {
    const tabs = [['favorites', 'Избранное', favoritesPanel], ['requests', 'Мои заявки', requestsPanel], ['profile', 'Профиль', async () => profilePanel()]];
    const list = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Разделы кабинета' });
    const panel = h('div', { role: 'tabpanel', id: 'tab-panel', tabindex: '0' });
    let current = location.hash.slice(1);
    if (!tabs.some(t => t[0] === current)) current = 'favorites';

    async function show(key) {
      current = key; showCurrent = { key, show };
      $$('[role=tab]', list).forEach(b => { const on = b.dataset.key === key; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
      panel.setAttribute('aria-labelledby', 'tab-' + key);
      panel.replaceChildren(await tabs.find(t => t[0] === key)[2]());
      window.KV.syncFavButtons();
      history.replaceState(null, '', '#' + key);
    }
    tabs.forEach(([key, label]) => list.append(h('button', { class: 'tab', role: 'tab', type: 'button', id: 'tab-' + key, 'data-key': key, 'aria-controls': 'tab-panel', text: label, onclick: () => show(key) })));
    list.addEventListener('keydown', e => {
      const keys = tabs.map(t => t[0]), i = keys.indexOf(current);
      const j = e.key === 'ArrowRight' ? (i + 1) % keys.length : e.key === 'ArrowLeft' ? (i - 1 + keys.length) % keys.length : -1;
      if (j < 0) return; e.preventDefault(); show(keys[j]); $('#tab-' + keys[j]).focus();
    });
    root.replaceChildren(h('p', { class: 'muted', text: 'Здравствуйте, ' + App.user.name + '!' }), list, panel);
    await show(current);
  }

  function render() { window.KV.updateAccountLinks(); return App.user ? renderUser() : renderGuest(); }
  ready.then(render);
})();
