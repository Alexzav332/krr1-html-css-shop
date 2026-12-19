// Геоданные для карты: координаты объектов, расстояния, маршруты и инфраструктура рядом.
// Все внешние сервисы бесплатные и без ключей: плитки OpenStreetMap, маршруты на сервере routing.openstreetmap.de
// (движок OSRM) и Overpass API (данные OSM). Если сервис недоступен, карта продолжает работать.

export const MOSCOW = [55.7558, 37.6173];
export const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
export const OFFICE = { name: 'Офис «Квадрат»', address: 'Пресненская наб., 12', lat: 55.7499, lng: 37.5370 };

// координаты объектов (приблизительно по адресу); у объектов, добавленных в админке, берутся p.lat / p.lng
const COORDS = {
  'kv-patriarshie': [55.7640, 37.5930],
  'kv-arbat': [55.7480, 37.5930],
  'kv-khamovniki': [55.7313, 37.5750],
  'kv-strogino': [55.8020, 37.4020],
  'nb-sokolniki': [55.7900, 37.6680],
  'nb-zil': [55.7060, 37.6570],
  'nb-mitino': [55.8465, 37.3580],
  'nb-khoroshevo': [55.7770, 37.5280],
  'house-rublevka': [55.7240, 37.2660],
  'house-novaya': [55.5650, 37.4950],
  'com-tverskaya': [55.7650, 37.6050],
  'com-city': [55.7490, 37.5390]
};

// центры районов: запасной вариант, если у объекта нет точных координат
const DISTRICTS = {
  'Митино': [55.846, 37.360], 'Строгино': [55.800, 37.402], 'Хорошёвский': [55.775, 37.520], 'Тверской': [55.765, 37.605],
  'Сокольники': [55.790, 37.668], 'Пресненский': [55.760, 37.560], 'Арбат': [55.749, 37.592], 'Хамовники': [55.731, 37.575],
  'ЗИЛ': [55.705, 37.655], 'Рублёвка': [55.724, 37.266], 'Коммунарка': [55.565, 37.495]
};

const valid = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

// → { lat, lng, approx } или null, если положение неизвестно
export function coordsOf(p) {
  const lat = Number(p.lat), lng = Number(p.lng);
  if (p.lat != null && p.lng != null && valid(lat, lng)) return { lat, lng, approx: false };
  const c = COORDS[p.id];
  if (c) return { lat: c[0], lng: c[1], approx: false };
  const d = DISTRICTS[p.district];
  return d ? { lat: d[0], lng: d[1], approx: true } : null;
}

/* ===== расстояния ===== */
export function distanceKm(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const fmtKm = km => km < 1 ? `${Math.round(km * 100) * 10} м` : `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: km < 10 ? 1 : 0 }).format(km)} км`;
export function fmtMin(min) {
  const m = Math.max(1, Math.round(min));
  return m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${m % 60 ? (m % 60) + ' мин' : ''}`.trim();
}

/* ===== подписи на маркерах ===== */
export const shortPrice = v => v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e8 ? 0 : 1).replace('.', ',').replace(',0', '')} млн` : `${Math.round(v / 1e3)} тыс`;
export const shortSqm = v => `${Math.round(v / 1e3)} тыс/м²`;
// цвет от зелёного (дёшево) к красному (дорого); тёмный оттенок, чтобы белый текст читался
export const heat = t => `hsl(${Math.round(145 - 145 * Math.max(0, Math.min(1, t)))} 62% 31%)`;

/* ===== ссылки во внешние карты ===== */
export const yandexRoute = (a, b, mode) => `https://yandex.ru/maps/?rtext=${a.lat},${a.lng}~${b.lat},${b.lng}&rtt=${mode === 'foot' ? 'pd' : 'auto'}`;
export const osmRoute = (a, b, mode) => `https://www.openstreetmap.org/directions?engine=${mode === 'foot' ? 'fossgis_osrm_foot' : 'fossgis_osrm_car'}&route=${a.lat}%2C${a.lng}%3B${b.lat}%2C${b.lng}`;

export const yandexPoint = p => `https://yandex.ru/maps/?pt=${p.lng},${p.lat}&z=16&l=map`;
export const osmPoint = p => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`;

/* ===== маршрут (OSRM). Ответ с устаревшим запросом отбрасывается через AbortSignal ===== */
const ROUTERS = {
  car: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
  foot: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/'
};
export async function fetchRoute(from, to, mode, signal) {
  const url = `${ROUTERS[mode] || ROUTERS.car}${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('router ' + res.status);
  const data = await res.json();
  const r = data.routes && data.routes[0];
  if (data.code !== 'Ok' || !r) throw new Error('no route');
  return { km: r.distance / 1000, min: r.duration / 60, line: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]), estimate: false };
}
// запасной вариант: по прямой с поправкой на извилистость дорог
export function estimateRoute(from, to, mode) {
  const straight = distanceKm(from, to), km = straight * 1.3, speed = mode === 'foot' ? 4.8 : 28;
  return { km, min: km / speed * 60, line: [[from.lat, from.lng], [to.lat, to.lng]], estimate: true };
}

/* ===== что рядом (Overpass API) ===== */
export const NEARBY_KINDS = [
  { id: 'metro', label: 'Метро', one: 'Метро', short: 'М', r: 1500, color: '#d6341f', tags: ['"railway"="station"]["station"="subway"'] },
  { id: 'school', label: 'Школы', one: 'Школа', short: 'Ш', r: 800, color: '#1f5fd6', tags: ['"amenity"="school"'] },
  { id: 'kinder', label: 'Детсады', one: 'Детсад', short: 'Д', r: 800, color: '#8a4bd6', tags: ['"amenity"="kindergarten"'] },
  { id: 'park', label: 'Парки', one: 'Парк', short: 'П', r: 1000, color: '#1c8a4a', tags: ['"leisure"="park"'] },
  { id: 'shop', label: 'Магазины', one: 'Магазин', short: 'М', r: 800, color: '#c27a00', tags: ['"shop"="supermarket"'] },
  { id: 'pharmacy', label: 'Аптеки', one: 'Аптека', short: 'А', r: 800, color: '#0e8fa3', tags: ['"amenity"="pharmacy"'] }
];

function kindOf(tags) {
  if (tags.station === 'subway') return 'metro';
  if (tags.amenity === 'school') return 'school';
  if (tags.amenity === 'kindergarten') return 'kinder';
  if (tags.leisure === 'park') return 'park';
  if (tags.shop === 'supermarket') return 'shop';
  if (tags.amenity === 'pharmacy') return 'pharmacy';
  return '';
}

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const nearbyCache = new Map();

export async function fetchNearby(pos, signal) {
  const key = pos.lat.toFixed(4) + ',' + pos.lng.toFixed(4);
  if (nearbyCache.has(key)) return nearbyCache.get(key);
  const parts = NEARBY_KINDS.map(k => `nwr[${k.tags[0]}](around:${k.r},${pos.lat},${pos.lng});`).join('');
  const body = new URLSearchParams({ data: `[out:json][timeout:20];(${parts});out center tags 200;` });
  let lastErr;
  for (const endpoint of OVERPASS) {
    try {
      const res = await fetch(endpoint, { method: 'POST', body, signal });
      if (!res.ok) throw new Error('overpass ' + res.status);
      const data = await res.json();
      const seen = new Set(), items = [];
      for (const el of data.elements || []) {
        const tags = el.tags || {}, kind = kindOf(tags), c = el.type === 'node' ? el : el.center;
        if (!kind || !c || seen.has(el.type + el.id)) continue;
        seen.add(el.type + el.id);
        const spot = { lat: c.lat, lng: c.lon };
        const km = distanceKm(pos, spot);
        if (km * 1000 > NEARBY_KINDS.find(k => k.id === kind).r) continue;
        items.push({ id: el.type + el.id, kind, name: tags['name:ru'] || tags.name || '', ...spot, km });
      }
      items.sort((a, b) => a.km - b.km);
      nearbyCache.set(key, items);
      return items;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error('overpass');
}
// пешком: ~4,8 км/ч с поправкой на повороты улиц
export const walkMin = km => km * 1.25 / 4.8 * 60;
