// Общее состояние приложения. Страницы остаются обычным HTML, а React-компоненты («острова»)
// живут в разных местах страницы и обмениваются данными через эти хранилища (useSyncExternalStore).
import { useSyncExternalStore, useEffect } from 'react';
import * as D from './data.js';

/* ===== localStorage без исключений ===== */
export const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* хранилище недоступно */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
};
export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ===== мини-хранилище ===== */
export function createStore(initial) {
  let state = initial;
  const subs = new Set();
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
      subs.forEach(f => f());
    },
    subscribe(f) { subs.add(f); return () => subs.delete(f); }
  };
}
// selector должен возвращать примитив или «стабильную» ссылку (иначе будет лишний рендер)
export const useStore = (store, selector = s => s) =>
  useSyncExternalStore(store.subscribe, () => selector(store.get()));

export const appStore = createStore({ ready: false, server: false, user: null, requestsVersion: 0 });
export const themeStore = createStore({ theme: document.documentElement.dataset.theme || 'light' });
export const toastStore = createStore({ list: [] });
export const dialogStore = createStore({ open: false, preset: {} });
export const recentStore = createStore({ ids: ls.get('kv-recent', []) });
export const compareStore = createStore({ ids: ls.get('kv-compare', []) });
export const searchesStore = createStore({ list: ls.get('kv-searches', []) });
export const propsStore = createStore({ list: null });

/* ===== уведомления ===== */
let toastId = 0;
export function toast(message, link) {
  const id = ++toastId;
  toastStore.set(s => ({ list: [...s.list, { id, message, link }] }));
  setTimeout(() => toastStore.set(s => ({ list: s.list.filter(t => t.id !== id) })), 5000);
}

/* ===== тема: светлая/тёмная. Анимация: 'wipe' (косая шторка) | 'fade' | 'circle' ===== */
const THEME_ANIM = 'wipe';
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('kv-theme', theme); } catch { /* ignore */ }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d1117' : '#1f5fd6');
  themeStore.set({ theme });
}
export function toggleTheme(originEl) {
  const next = themeStore.get().theme === 'dark' ? 'light' : 'dark';
  if (!document.startViewTransition || reduceMotion()) { applyTheme(next); return; }
  const vt = document.startViewTransition(() => applyTheme(next));
  const root = document.documentElement, pseudo = '::view-transition-new(root)';
  vt.ready.then(() => {
    if (THEME_ANIM === 'fade') {
      root.animate({ opacity: [0, 1] }, { duration: 500, easing: 'ease', pseudoElement: pseudo });
    } else if (THEME_ANIM === 'circle' && originEl) {
      const r = originEl.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'ease-in-out', pseudoElement: pseudo });
    } else {
      const w = innerWidth, s = Math.min(260, w * .3);
      root.animate({ clipPath: [
        `polygon(0px 0px, 0px 0px, ${-s}px 100%, 0px 100%)`,
        `polygon(0px 0px, ${w + s}px 0px, ${w}px 100%, 0px 100%)`] },
      { duration: 750, easing: 'cubic-bezier(.65, 0, .35, 1)', pseudoElement: pseudo });
    }
  }).catch(() => {});
}

/* ===== «Вы смотрели» ===== */
const RECENT_KEY = 'kv-recent';
export function pushRecent(id) {
  const ids = [id, ...recentStore.get().ids.filter(x => x !== id)].slice(0, 8);
  ls.set(RECENT_KEY, ids); recentStore.set({ ids });
}
export function clearRecent() { ls.del(RECENT_KEY); recentStore.set({ ids: [] }); }

/* ===== сравнение объектов (до 3) ===== */
export const COMPARE_MAX = 3;
export function toggleCompare(id) {
  const ids = compareStore.get().ids;
  let next;
  if (ids.includes(id)) next = ids.filter(x => x !== id);
  else if (ids.length >= COMPARE_MAX) { toast(`Сравнивать можно до ${COMPARE_MAX} объектов. Уберите один из выбранных.`); return; }
  else next = [...ids, id];
  ls.set('kv-compare', next); compareStore.set({ ids: next });
}
export function clearCompare() { ls.del('kv-compare'); compareStore.set({ ids: [] }); }

/* ===== сохранённые поиски (подписки): запоминаем фильтры и объекты, которые уже видел пользователь ===== */
const saveSearches = list => { ls.set('kv-searches', list); searchesStore.set({ list }); };
export function addSearch(entry) { saveSearches([entry, ...searchesStore.get().list].slice(0, 10)); }
export const removeSearch = id => saveSearches(searchesStore.get().list.filter(s => s.id !== id));
export const markSearchSeen = (id, seen) => saveSearches(searchesStore.get().list.map(s => s.id === id ? { ...s, seen } : s));

/* ===== слой данных: сервер на Go или localStorage (для GitHub Pages) ===== */
const hashText = async text => {
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kv:' + text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let x = 5381; for (const ch of text) x = ((x << 5) + x + ch.charCodeAt(0)) | 0; return String(x);
};
async function http(path, opts = {}) {
  const token = ls.get('kv-token', null);
  const res = await fetch('api/' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}
const localUsers = () => ls.get('kv-users', {});
// Режим без сервера: администратором считается владелец этого e-mail. Это ДЕМО: защиты в браузере нет.
// Настоящая проверка роли происходит на сервере (backend/admin.go).
export const LOCAL_ADMIN_EMAIL = 'admin@kvadrat.ru';
const publicUser = u => ({ name: u.name, email: u.email, favorites: u.favorites || [], role: u.email === LOCAL_ADMIN_EMAIL ? 'admin' : 'user' });
const server = () => appStore.get().server;
const me = () => appStore.get().user;

export const api = {
  async detect() {
    try { const r = await fetch('api/health', { cache: 'no-store' }); const j = await r.json(); appStore.set({ server: j.ok === true }); }
    catch { appStore.set({ server: false }); }
  },
  async me() {
    if (server()) {
      if (!ls.get('kv-token', null)) return null;
      try { return (await http('me')).user; } catch { ls.del('kv-token'); return null; }
    }
    const email = ls.get('kv-session', null), u = email && localUsers()[email];
    return u ? publicUser(u) : null;
  },
  async register({ name, email, password }) {
    if (server()) { const r = await http('register', { method: 'POST', body: { name, email, password } }); ls.set('kv-token', r.token); return r.user; }
    const users = localUsers(); email = email.toLowerCase();
    if (users[email]) throw new Error('Пользователь с таким e-mail уже есть');
    users[email] = { name, email, pass: await hashText(password), favorites: [], requests: [] };
    ls.set('kv-users', users); ls.set('kv-session', email); return publicUser(users[email]);
  },
  async login({ email, password }) {
    if (server()) { const r = await http('login', { method: 'POST', body: { email, password } }); ls.set('kv-token', r.token); return r.user; }
    const users = localUsers(), u = users[email.toLowerCase()];
    if (!u || u.pass !== await hashText(password)) throw new Error('Неверный e-mail или пароль');
    ls.set('kv-session', u.email); return publicUser(u);
  },
  async logout() {
    if (server()) { try { await http('logout', { method: 'POST' }); } catch { /* ignore */ } ls.del('kv-token'); }
    else ls.del('kv-session');
  },
  async toggleFavorite(id) {
    if (server()) return (await http('favorites/' + encodeURIComponent(id), { method: 'POST' })).favorites;
    const users = localUsers(), u = users[me().email], i = u.favorites.indexOf(id);
    if (i >= 0) u.favorites.splice(i, 1); else u.favorites.push(id);
    ls.set('kv-users', users); return u.favorites;
  },
  async addRequest(data) {
    if (server()) return http('requests', { method: 'POST', body: data });
    const entry = { id: String(Date.now()), status: 'new', createdAt: new Date().toISOString(), ...data };
    if (me()) { const users = localUsers(); users[me().email].requests.push(entry); ls.set('kv-users', users); }
    else ls.set('kv-requests', ls.get('kv-requests', []).concat(entry));
    return { ok: true };
  },
  async cancelRequest(id) {
    if (server()) return (await http('requests/' + encodeURIComponent(id) + '/cancel', { method: 'POST' })).request;
    const users = localUsers(), u = me() && users[me().email];
    const r = u && (u.requests || []).find(x => String(x.id) === String(id));
    if (!r) throw new Error('Заявка не найдена');
    if (r.status === 'cancelled') throw new Error('Заявка уже отменена');
    r.status = 'cancelled'; r.cancelledAt = new Date().toISOString();
    ls.set('kv-users', users); return r;
  },
  async myRequests() {
    if (server()) return (await http('my-requests')).requests || [];
    return me() ? (localUsers()[me().email].requests || []) : [];
  },
  async listReviews() {
    if (server()) return (await http('reviews')).reviews || [];
    const hidden = ls.get('kv-hidden-reviews', []);
    return D.REVIEWS.concat(ls.get('kv-reviews', [])).filter(r => !hidden.includes(r.id));
  },
  async addReview(data) {
    if (server()) return (await http('reviews', { method: 'POST', body: data })).review;
    const entry = { id: 'r-' + Date.now(), createdAt: new Date().toISOString().slice(0, 10), ...data };
    ls.set('kv-reviews', ls.get('kv-reviews', []).concat(entry));
    return entry;
  },

  /* ----- админ-панель (на сервере каждый запрос проверяет роль admin) ----- */
  admin: {
    async requests() {
      if (server()) return (await http('admin/requests')).requests || [];
      const out = [];
      Object.values(localUsers()).forEach(u => (u.requests || []).forEach(r => out.push({ ...r, email: r.email || u.email, owner: u.email })));
      ls.get('kv-requests', []).forEach(r => out.push({ ...r, owner: '' }));
      return out;
    },
    async setStatus(r, status) {
      if (server()) return (await http('admin/requests/' + encodeURIComponent(r.id), { method: 'PATCH', body: { status } })).request;
      if (r.owner) {
        const users = localUsers(), item = (users[r.owner].requests || []).find(x => String(x.id) === String(r.id));
        if (item) item.status = status;
        ls.set('kv-users', users);
      } else {
        const list = ls.get('kv-requests', []), item = list.find(x => String(x.id) === String(r.id));
        if (item) item.status = status;
        ls.set('kv-requests', list);
      }
      return { ...r, status };
    },
    async saveProperty(p, isNew) {
      if (server()) return (await http(isNew ? 'admin/properties' : 'admin/properties/' + encodeURIComponent(p.id), { method: isNew ? 'POST' : 'PUT', body: p })).property;
      const ov = adminOv();
      if (isNew) ov.added.push(p);
      else if (ov.added.some(x => x.id === p.id)) ov.added = ov.added.map(x => x.id === p.id ? p : x);
      else ov.edited[p.id] = p;
      ls.set(ADMIN_PROPS, ov); return p;
    },
    async deleteProperty(id) {
      if (server()) { await http('admin/properties/' + encodeURIComponent(id), { method: 'DELETE' }); return; }
      const ov = adminOv();
      if (ov.added.some(x => x.id === id)) ov.added = ov.added.filter(x => x.id !== id);
      else { ov.removed.push(id); delete ov.edited[id]; }
      ls.set(ADMIN_PROPS, ov);
    },
    async deleteReview(id) {
      if (server()) { await http('admin/reviews/' + encodeURIComponent(id), { method: 'DELETE' }); return; }
      const own = ls.get('kv-reviews', []);
      if (own.some(r => r.id === id)) ls.set('kv-reviews', own.filter(r => r.id !== id));
      else ls.set('kv-hidden-reviews', ls.get('kv-hidden-reviews', []).concat(id));
    }
  }
};

// первая загрузка: определяем, есть ли Go-сервер, и восстанавливаем сессию
export const ready = (async () => {
  await api.detect();
  const user = await api.me();
  appStore.set({ ready: true, user });
})();

/* ===== действия, которыми пользуются компоненты ===== */
export async function login(creds) { const user = await api.login(creds); appStore.set({ user }); return user; }
export async function register(data) { const user = await api.register(data); appStore.set({ user }); return user; }
export async function logout() { await api.logout(); appStore.set({ user: null }); }
export async function toggleFavorite(id) {
  await ready;
  if (!me()) { toast('Чтобы сохранять избранное, войдите в личный кабинет.', { href: 'account.html', text: 'Войти' }); return; }
  try {
    const favorites = await api.toggleFavorite(id);
    appStore.set(s => ({ user: { ...s.user, favorites } }));
  } catch (err) { toast(err.message); }
}
export const bumpRequests = () => appStore.set(s => ({ requestsVersion: s.requestsVersion + 1 }));
export const openRequestDialog = (preset = {}) => dialogStore.set({ open: true, preset: { ...preset, key: Date.now() } });
export const closeRequestDialog = () => dialogStore.set({ open: false });

/* ===== объекты: данные сервера или (без сервера) локальные данные + правки админа из localStorage ===== */
const ADMIN_PROPS = 'kv-admin-props';
const adminOv = () => ({ added: [], edited: {}, removed: [], ...ls.get(ADMIN_PROPS, {}) });
function withLocalAdmin(base) {
  const ov = adminOv();
  return base.filter(p => !ov.removed.includes(p.id)).map(p => ov.edited[p.id] || p).concat(ov.added);
}
const initialProps = withLocalAdmin(D.PROPERTIES);
let propsPromise;
async function fetchProperties() {
  try {
    const res = await fetch('api/properties', { cache: 'no-store' });
    const data = await res.json();
    if (Array.isArray(data.properties) && data.properties.length) return data.properties;
  } catch { /* без сервера — берём локальные данные */ }
  return withLocalAdmin(D.PROPERTIES);
}
export function useProperties() {
  const list = useStore(propsStore, s => s.list);
  useEffect(() => { propsPromise ||= fetchProperties().then(l => propsStore.set({ list: l })); }, []);
  return list || initialProps;
}
// после правок в админ-панели: перечитываем объекты, все компоненты обновятся сами
export async function reloadProperties() { propsStore.set({ list: await fetchProperties() }); }

/* ===== мелкие помощники ===== */
export const plural = (n, [one, few, many]) =>
  (n % 10 === 1 && n % 100 !== 11) ? one : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? few : many;
