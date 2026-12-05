'use strict';
/* Отзывы: страница reviews.html (список, фильтр, сортировка, форма) и сводка рейтинга на главной.
   Данные: сервер на Go (GET/POST api/reviews) или, без сервера, стартовые отзывы + localStorage. */
(() => {
  const { $, h, Api, App, ready, toast } = window.KV;
  const page = document.body.dataset.page;
  const DEALS = ['Покупка', 'Продажа', 'Ипотека', 'Аренда'];
  const PAGE_SIZE = 9;

  const fmtAvg = n => n.toFixed(1).replace('.', ',');
  const plural = (n, [one, few, many]) => (n % 10 === 1 && n % 100 !== 11) ? one : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? few : many;
  const countText = n => `${n} ${plural(n, ['отзыв', 'отзыва', 'отзывов'])}`;
  const hue = name => { let x = 0; for (const ch of name) x = (x * 31 + ch.charCodeAt(0)) % 360; return x; };
  const initials = name => name.trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase();
  const monthYear = iso => {
    const d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
    return isNaN(d) ? '' : d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
  };
  const stars = n => h('span', { class: 'stars', role: 'img', 'aria-label': `Оценка ${n} из 5` }, '★'.repeat(n), n < 5 ? h('span', { class: 'off', text: '★'.repeat(5 - n) }) : null);

  function stats(list) {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    list.forEach(r => { counts[r.rating] = (counts[r.rating] || 0) + 1; });
    const avg = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0;
    return { counts, avg, total: list.length };
  }

  function reviewCard(r) {
    return h('li', { class: 'review' },
      h('div', { class: 'review-head' },
        h('span', { class: 'avatar', style: `--h:${hue(r.name)}`, 'aria-hidden': 'true', text: initials(r.name) }),
        h('div', {}, h('strong', { text: r.name }), h('small', { text: [r.deal, monthYear(r.createdAt)].filter(Boolean).join(' · ') }))),
      stars(r.rating),
      h('p', { text: r.text }));
  }

  /* ===== Главная: только актуальная сводка рейтинга (три отзыва лежат в HTML) ===== */
  async function initHome() {
    const avgEl = $('#rev-avg'); if (!avgEl) return;
    try {
      await ready;
      const { avg, total } = stats(await Api.listReviews());
      if (!total) return;
      avgEl.textContent = fmtAvg(avg);
      $('#rev-count').textContent = `на основе ${countText(total)}`;
      $('#rev-stars').setAttribute('aria-label', `Средняя оценка ${fmtAvg(avg)} из 5`);
    } catch (e) { /* остаются значения из разметки */ }
  }

  /* ===== Страница отзывов ===== */
  async function initReviewsPage() {
    const state = { list: [], filter: 0, sort: 'new', shown: PAGE_SIZE };
    const listEl = $('#rv-list'), countEl = $('#rv-count'), moreRow = $('#rv-more-row'), filtersEl = $('#rv-filters');

    function renderSummary() {
      const { counts, avg, total } = stats(state.list);
      $('#rv-avg').textContent = total ? fmtAvg(avg) : '—';
      $('#rv-total').textContent = total ? `на основе ${countText(total)}` : 'Пока нет отзывов';
      $('#rv-stars').setAttribute('aria-label', total ? `Средняя оценка ${fmtAvg(avg)} из 5` : 'Оценок пока нет');
      $('#rv-bars').replaceChildren(...[5, 4, 3, 2, 1].map(n => {
        const pct = total ? Math.round(counts[n] / total * 100) : 0;
        return h('li', { class: 'rating-row' },
          h('span', { class: 'rb-label', text: `${n} ★` }),
          h('span', { class: 'rb-track', 'aria-hidden': 'true' }, h('span', { class: 'rb-fill', style: `width:${pct}%` })),
          h('span', { class: 'rb-num', text: String(counts[n]) }, h('span', { class: 'visually-hidden', text: ` — ${plural(counts[n], ['отзыв', 'отзыва', 'отзывов'])} с оценкой ${n}` })));
      }));
      filtersEl.replaceChildren(...[0, 5, 4, 3, 2, 1].map(n => h('button', {
        class: 'chip-btn rv-chip', type: 'button', 'aria-pressed': String(state.filter === n),
        text: n === 0 ? `Все (${total})` : `${n} ★ (${counts[n]})`,
        onclick: () => { state.filter = n; state.shown = PAGE_SIZE; render(); }
      })));
    }

    function render() {
      renderSummary();
      let items = state.list.filter(r => !state.filter || r.rating === state.filter);
      const byDate = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id));
      const sorters = { new: byDate, high: (a, b) => b.rating - a.rating || byDate(a, b), low: (a, b) => a.rating - b.rating || byDate(a, b) };
      items = items.slice().sort(sorters[state.sort] || byDate);
      const visible = items.slice(0, state.shown);
      listEl.replaceChildren(...(visible.length ? visible.map(reviewCard) : [h('li', { class: 'muted', text: 'Отзывов с такой оценкой пока нет.' })]));
      countEl.textContent = items.length ? `Показано ${visible.length} из ${items.length}` : '';
      moreRow.hidden = items.length <= state.shown;
    }

    $('#rv-more').addEventListener('click', () => { state.shown += PAGE_SIZE; render(); });
    $('#rv-sort').addEventListener('change', e => { state.sort = e.target.value; render(); });

    async function load() {
      try { state.list = await Api.listReviews(); }
      catch (e) { state.list = []; listEl.replaceChildren(h('li', { class: 'muted', text: 'Не удалось загрузить отзывы. Попробуйте обновить страницу.' })); return; }
      render();
    }
    await ready;
    await load();

    /* ----- форма ----- */
    const host = $('#review-form-host');
    const err = id => h('span', { class: 'field-error', id: `rv-${id}-err` });
    const nameEl = h('input', { id: 'rv-name', name: 'name', type: 'text', autocomplete: 'name', required: true, maxlength: 60, 'aria-describedby': 'rv-name-err' });
    const dealEl = h('select', { id: 'rv-deal', name: 'deal', required: true, 'aria-describedby': 'rv-deal-err' },
      h('option', { value: '', text: 'Выберите' }), DEALS.map(d => h('option', { value: d, text: d })));
    const textEl = h('textarea', { id: 'rv-text', name: 'text', required: true, maxlength: 600, rows: 5, 'aria-describedby': 'rv-text-hint rv-text-err' });
    const hint = h('span', { class: 'hint', id: 'rv-text-hint', text: 'От 20 до 600 символов · 0/600' });
    const consent = h('input', { type: 'checkbox', id: 'rv-consent', name: 'consent', required: true, 'aria-describedby': 'rv-consent-err' });
    const status = h('div', { class: 'form-status', role: 'status', 'aria-live': 'polite' });
    const starInput = h('div', { class: 'star-input' }, [5, 4, 3, 2, 1].flatMap(n => [
      h('input', { type: 'radio', name: 'rating', id: `rv-r${n}`, value: String(n), 'aria-describedby': 'rv-rating-err' }),
      h('label', { for: `rv-r${n}`, title: `${n} из 5` }, h('span', { class: 'visually-hidden', text: `${n} из 5` }), h('span', { 'aria-hidden': 'true', text: '★' }))
    ]));
    const field = (label, forId, control, extra, e) => h('div', { class: 'field' }, h('label', { for: forId, text: label }), control, extra, e);
    const form = h('form', { novalidate: true, 'aria-label': 'Форма отзыва' },
      h('div', { class: 'form-grid' },
        field('Имя', 'rv-name', nameEl, null, err('name')),
        field('С чем мы вам помогли', 'rv-deal', dealEl, null, err('deal')),
        h('fieldset', { class: 'star-field full' }, h('legend', { text: 'Ваша оценка' }), starInput, err('rating')),
        h('div', { class: 'field full' }, h('label', { for: 'rv-text', text: 'Ваш отзыв' }), textEl, hint, err('text'))),
      h('div', { class: 'check' }, consent, h('label', { for: 'rv-consent', text: 'Согласен на публикацию отзыва и обработку персональных данных' })),
      err('consent'),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', type: 'submit', text: 'Опубликовать отзыв' })),
      status);
    host.replaceChildren(form);
    if (App.user) nameEl.value = App.user.name;

    const rules = {
      name: () => nameEl.value.trim().length >= 2 || 'Введите имя (минимум 2 символа)',
      deal: () => !!dealEl.value || 'Выберите, с чем мы вам помогли',
      rating: () => !!form.querySelector('input[name=rating]:checked') || 'Поставьте оценку от 1 до 5',
      text: () => { const n = textEl.value.trim().length; return (n >= 20 && n <= 600) || 'Расскажите подробнее: нужно минимум 20 символов'; },
      consent: () => consent.checked || 'Нужно согласие на публикацию отзыва'
    };
    const controls = { name: nameEl, deal: dealEl, text: textEl, consent };
    const validate = key => {
      const res = rules[key](), ok = res === true, el = controls[key];
      $(`#rv-${key}-err`).textContent = ok ? '' : res;
      if (el) el.setAttribute('aria-invalid', String(!ok));
      return ok;
    };
    Object.keys(controls).forEach(k => controls[k].addEventListener('blur', () => validate(k)));
    // select и чекбокс не теряют фокус при выборе — проверяем сразу по change
    form.addEventListener('change', e => { const k = e.target.name; if (rules[k]) validate(k); });
    textEl.addEventListener('input', () => { hint.textContent = `От 20 до 600 символов · ${textEl.value.length}/600`; });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      status.className = 'form-status'; status.textContent = '';
      const bad = Object.keys(rules).filter(k => !validate(k));
      if (bad.length) {
        const first = bad[0] === 'rating' ? form.querySelector('input[name=rating]') : controls[bad[0]];
        first.focus();
        status.className = 'form-status err'; status.textContent = 'Проверьте поля формы: есть ошибки.';
        return;
      }
      const btn = $('button[type=submit]', form); btn.disabled = true;
      try {
        await Api.addReview({ name: nameEl.value.trim(), deal: dealEl.value, rating: Number(form.querySelector('input[name=rating]:checked').value), text: textEl.value.trim() });
        form.reset(); hint.textContent = 'От 20 до 600 символов · 0/600';
        if (App.user) nameEl.value = App.user.name;
        Object.values(controls).forEach(el => el.removeAttribute('aria-invalid'));
        state.filter = 0; state.sort = 'new'; state.shown = PAGE_SIZE; $('#rv-sort').value = 'new';
        await load();
        status.className = 'form-status ok'; status.textContent = 'Спасибо! Ваш отзыв опубликован — он в начале списка.';
        toast('Спасибо за отзыв!', { href: '#rv-list', text: 'Посмотреть' });
      } catch (err) {
        status.className = 'form-status err'; status.textContent = err.message || 'Не удалось отправить отзыв.';
      } finally { btn.disabled = false; }
    });
  }

  if (page === 'home') initHome();
  if (page === 'reviews') initReviewsPage();
})();
