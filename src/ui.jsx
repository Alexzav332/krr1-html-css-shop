// Общие интерфейсные компоненты: шапка (тема, кабинет, меню), уведомления, «наверх», чат, бегущие цифры
import { useEffect, useRef, useState } from 'react';
import { useNewMatches } from './searches.jsx';
import { appStore, themeStore, toastStore, useStore, toggleTheme, reduceMotion, ls, openRequestDialog } from './store.js';

/* ===== 1. Тема: светлая/тёмная ===== */
export function ThemeToggle() {
  const theme = useStore(themeStore, s => s.theme);
  const ref = useRef(null);
  const dark = theme === 'dark';
  return (
    <button ref={ref} className="icon-btn theme-toggle" type="button" aria-pressed={dark}
      aria-label={dark ? 'Включить светлую тему' : 'Включить тёмную тему'} onClick={() => toggleTheme(ref.current)}>
      <span className="sun" aria-hidden="true">☀</span><span className="moon" aria-hidden="true">☾</span>
    </button>
  );
}

export function AccountLink() {
  const user = useStore(appStore, s => s.user);
  const fresh = useNewMatches();
  const label = (user ? 'Личный кабинет: ' + user.name : 'Личный кабинет') + (fresh ? `, новых объектов по подпискам: ${fresh}` : '');
  const current = location.pathname.endsWith('account.html') ? 'page' : undefined;
  return (
    <a className={'icon-btn account-link' + (user ? ' is-user' : '')} href={fresh ? "account.html#searches" : "account.html"} aria-label={label} title={label} aria-current={current}>
      <svg className="acc-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" hidden={!!user}>
        <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="acc-letter" aria-hidden="true" hidden={!user}>{user ? user.name.trim().charAt(0).toUpperCase() : ''}</span>
      {fresh > 0 && <span className="acc-badge" aria-hidden="true">{fresh > 9 ? '9+' : fresh}</span>}
    </a>
  );
}

// мобильное меню: переключает класс у <header>, остальная разметка остаётся статичной
export function Burger() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const header = document.querySelector('.site-header');
    if (header) header.classList.toggle('nav-open', open);
  }, [open]);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    const mq = window.matchMedia('(min-width: 900px)'), onMq = () => setOpen(false);
    document.addEventListener('keydown', onKey); mq.addEventListener('change', onMq);
    return () => { document.removeEventListener('keydown', onKey); mq.removeEventListener('change', onMq); };
  }, []);
  return (
    <button className="icon-btn burger" type="button" aria-expanded={open} aria-controls="site-nav"
      aria-label={open ? 'Закрыть меню' : 'Открыть меню'} onClick={() => setOpen(o => !o)}>
      <span aria-hidden="true">☰</span>
    </button>
  );
}

export function HeaderActions() {
  return <><ThemeToggle /><AccountLink /><Burger /></>;
}

/* ===== уведомления ===== */
export function Toasts() {
  const list = useStore(toastStore, s => s.list);
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {list.map(t => (
        <div className="toast" key={t.id}>{t.message}{t.link && <> <a href={t.link.href}>{t.link.text}</a></>}</div>
      ))}
    </div>
  );
}

/* ===== бегущие цифры ===== */
export function CountUp({ count, suffix = '' }) {
  const target = Number(count);
  const [val, setVal] = useState(target);
  const ref = useRef(null);
  useEffect(() => {
    if (reduceMotion() || !('IntersectionObserver' in window)) return;
    setVal(0);
    let raf;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now(), dur = 1800;
      const tick = now => {
        const p = Math.min((now - t0) / dur, 1);
        setVal(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: .4 });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [target]);
  return <span ref={ref}>{val.toLocaleString('ru-RU') + suffix}</span>;
}

/* ===== кнопка «Наверх» с кольцом прогресса ===== */
export function ToTop() {
  const [{ progress, show }, setS] = useState({ progress: 0, show: false });
  const R = 20, C = 2 * Math.PI * R;
  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight, y = window.scrollY;
      setS({ progress: max > 0 ? Math.min(y / max, 1) : 0, show: y > 480 });
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', update); };
  }, []);
  const up = () => {
    window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    const skip = document.querySelector('.skip-link'); if (skip) { skip.focus({ preventScroll: true }); skip.blur(); }
  };
  return (
    <button className={'to-top-fab' + (show ? ' show' : '')} type="button" aria-label="Наверх" title="Наверх" onClick={up}>
      <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <circle className="tt-track" cx="24" cy="24" r={R} />
        <circle className="tt-ring" cx="24" cy="24" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
        <path className="tt-arrow" d="M24 32V17M17 23l7-7 7 7" />
      </svg>
    </button>
  );
}

/* ===== глобальные эффекты: появление блоков при прокрутке и кнопки «Оставить заявку» из статичного HTML ===== */
export function Effects() {
  useEffect(() => {
    const items = Array.from(document.querySelectorAll('.reveal'));
    if (!('IntersectionObserver' in window) || reduceMotion()) { items.forEach(i => i.classList.add('is-visible')); }
    else {
      const io = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
      }), { threshold: .12 });
      items.forEach(i => io.observe(i));
    }
    const onClick = e => {
      const opener = e.target.closest('[data-open-request]');
      if (opener) openRequestDialog({ property: opener.dataset.propertyId || '', topic: opener.dataset.topic || '' });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}

/* ===== 4. Чат поддержки (слева внизу) ===== */
const BOT = [
  [/ипотек|кредит/i, 'Работаем с ведущими банками, ставки от 6% по программам для новостроек. Оставьте заявку — рассчитаем платёж и подадим документы.'],
  [/цен|стоим|сколько/i, 'Цены указаны в карточках объектов. Отфильтровать по бюджету можно на странице «Каталог».'],
  [/просмотр|посмотр|показ/i, 'Организуем просмотр в удобное время, обычно в течение 1–2 дней. Нажмите «Оставить заявку» на нужном объекте.'],
  [/документ|сделк|юрист|провер/i, 'Юристы проверяют историю объекта и сопровождают сделку: от аванса до регистрации в Росреестре.'],
  [/адрес|офис|контакт|телефон|где/i, 'Наш офис: Москва, Пресненская наб., 12. Телефон: +7 (495) 000-00-00, пн–пт 9:00–18:00.'],
  [/привет|здравствуй|добрый/i, 'Здравствуйте! Подскажем по объектам, ипотеке и просмотрам. Что вас интересует?'],
  [/оператор|человек|менеджер/i, 'Передадим вопрос менеджеру. Оставьте заявку на странице «Заявка» — ответим в рабочее время.']
];
const FALLBACK = 'Уточните, пожалуйста: вас интересует покупка, продажа, ипотека или просмотр? Либо оставьте заявку — менеджер перезвонит.';
const QUICK = ['Ипотека', 'Записаться на просмотр', 'Контакты офиса'];
const HELLO = { text: 'Здравствуйте! Я помощник «Квадрата». Чем могу помочь?', me: false };

export function Chat() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState(() => { const h = ls.get('kv-chat', []); return h.length ? h : [HELLO]; });
  const logRef = useRef(null), inputRef = useRef(null), fabRef = useRef(null);
  const timers = useRef([]);

  useEffect(() => { ls.set('kv-chat', msgs.slice(-30)); }, [msgs]);
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs, open]);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const send = raw => {
    const t = raw.trim(); if (!t) return;
    setMsgs(m => [...m, { text: t, me: true }]);
    const hit = BOT.find(([re]) => re.test(t));
    const answer = hit ? hit[1] : FALLBACK;
    timers.current.push(setTimeout(() => setMsgs(m => [...m, { text: answer, me: false }]), reduceMotion() ? 0 : 700));
  };
  const close = () => { setOpen(false); fabRef.current?.focus(); };

  return (
    <>
      <section className={'chat-panel' + (open ? ' open' : '')} id="chat-panel" role="dialog" aria-label="Чат с поддержкой"
        onKeyDown={e => { if (e.key === 'Escape') close(); }}>
        <div className="chat-head">
          <div><strong>Поддержка «Квадрат»</strong><small>Обычно отвечаем сразу</small></div>
          <button className="icon-btn" type="button" aria-label="Закрыть чат" onClick={close}>×</button>
        </div>
        <div className="chat-log" role="log" aria-live="polite" aria-label="Сообщения чата" ref={logRef}>
          {msgs.map((m, i) => <div key={i} className={'msg' + (m.me ? ' me' : '')}>{m.text}</div>)}
        </div>
        <div className="chat-quick">
          {QUICK.map(q => <button key={q} className="chip-btn" type="button" onClick={() => send(q)}>{q}</button>)}
        </div>
        <form className="chat-form" onSubmit={e => { e.preventDefault(); send(text); setText(''); }}>
          <input ref={inputRef} type="text" id="chat-input" aria-label="Ваше сообщение" placeholder="Напишите сообщение…"
            autoComplete="off" maxLength={300} value={text} onChange={e => setText(e.target.value)} />
          <button className="btn btn-sm" type="submit">Отправить</button>
        </form>
      </section>
      <button ref={fabRef} className="chat-fab" type="button" aria-expanded={open} aria-controls="chat-panel"
        aria-label={open ? 'Закрыть чат с поддержкой' : 'Открыть чат с поддержкой'} onClick={() => setOpen(o => !o)}>💬</button>
    </>
  );
}
