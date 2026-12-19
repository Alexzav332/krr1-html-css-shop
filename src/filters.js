// Фильтрация каталога вынесена отдельно: её используют каталог, подписки на поиск и карта районов
import * as D from './data.js';

export const EMPTY = { q: '', cat: '', rooms: '', max: '', sort: '' };

export function filterProperties(all, f) {
  const q = (f.q || '').trim().toLowerCase();
  const out = all.filter(p =>
    (!f.cat || p.category === f.cat) &&
    (!f.max || p.price <= Number(f.max)) &&
    (!f.rooms || (f.rooms === '4' ? p.rooms >= 4 : p.rooms === Number(f.rooms))) &&
    (!q || (p.title + ' ' + p.district + ' ' + p.address).toLowerCase().includes(q)));
  const sorters = { 'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price, 'area-desc': (a, b) => b.area - a.area };
  return sorters[f.sort] ? out.slice().sort(sorters[f.sort]) : out;
}

// есть ли хоть один «содержательный» фильтр (сортировка не считается)
export const hasFilters = f => Object.entries(f).some(([k, v]) => k !== 'sort' && v);

export function describeFilters(f) {
  const parts = [];
  if (f.cat) parts.push(D.CATEGORIES[f.cat] || f.cat);
  if (f.rooms) parts.push(f.rooms === '0' ? 'студия' : f.rooms === '4' ? '4+ комн.' : f.rooms + ' комн.');
  if (f.max) parts.push('до ' + Number(f.max) / 1000000 + ' млн ₽');
  if (f.q) parts.push('«' + f.q.trim() + '»');
  return parts.join(' · ') || 'Все объекты';
}

export const filtersToQuery = f => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
