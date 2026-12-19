// Инструменты выбранного объекта на карте: D. маршрут и E. «что рядом».
// Компонент сам рисует свои слои на карте Leaflet (через эффекты) и убирает их при закрытии вкладки.
import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import * as D from './data.js';
import { reduceMotion } from './store.js';
import {
  OFFICE, NEARBY_KINDS, fetchRoute, estimateRoute, fetchNearby, walkMin,
  distanceKm, fmtKm, fmtMin, yandexRoute, osmRoute
} from './geo.js';

const ll = pos => [pos.lat, pos.lng];
const TIMEOUT = 12000;

// запрос с таймаутом и отменой: ответ устаревшего запроса не попадёт в состояние
function useRequest(run, deps, enabled) {
  const [state, setState] = useState({ status: 'idle' });
  useEffect(() => {
    if (!enabled) return;
    const ctl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, TIMEOUT);
    setState({ status: 'loading' });
    run(ctl.signal)
      .then(data => setState({ status: 'ok', data }))
      .catch(err => { if (err.name === 'AbortError' && !timedOut) return; setState({ status: 'error' }); })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [enabled, ...deps]);   // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

/* ===== D. Маршрут ===== */
function RoutePanel({ map, p, pos, me }) {
  const [mode, setMode] = useState('car');       // 'car' | 'foot'
  const [from, setFrom] = useState('office');    // 'office' | 'me'
  const origin = from === 'me' && me ? me : OFFICE;
  const req = useRequest(signal => fetchRoute(origin, pos, mode, signal), [mode, origin.lat, origin.lng, pos.lat, pos.lng], true);
  // если маршрутизатор не ответил, показываем оценку по прямой (и говорим об этом)
  const route = useMemo(() => req.status === 'ok' ? req.data : req.status === 'error' ? estimateRoute(origin, pos, mode) : null,
    [req, mode, origin.lat, origin.lng, pos.lat, pos.lng]);

  useEffect(() => {
    if (!map || !route) return;
    const line = L.polyline(route.line, { className: 'kv-route' + (route.estimate ? ' is-estimate' : ''), interactive: false }).addTo(map);
    const start = L.marker(ll(origin), {
      keyboard: false, interactive: false,
      icon: L.divIcon({ className: 'kv-origin', html: `<span>${from === 'me' ? 'Я' : 'К'}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] })
    }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [56, 56], maxZoom: 16, animate: !reduceMotion() });
    return () => { line.remove(); start.remove(); };
  }, [map, route]);   // eslint-disable-line react-hooks/exhaustive-deps

  const seg = (value, label) => (
    <button type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>
  );
  return (
    <div className="tool-body">
      <div className="tool-row">
        <div className="seg" role="group" aria-label="Способ передвижения">{seg('car', 'На авто')}{seg('foot', 'Пешком')}</div>
        <div className="field tool-field"><label htmlFor="route-from">Откуда</label>
          <select id="route-from" value={from} onChange={e => setFrom(e.target.value)}>
            <option value="office">{`${OFFICE.name}, ${OFFICE.address}`}</option>
            <option value="me" disabled={!me}>{me ? 'Моё местоположение' : 'Моё местоположение (нажмите «Рядом со мной»)'}</option>
          </select></div>
      </div>
      <div className="tool-out" role="status" aria-live="polite">
        {req.status === 'loading' && <p className="muted">Строим маршрут…</p>}
        {route && (
          <>
            <p className="route-big"><strong>{fmtKm(route.km)}</strong><span>{`${route.estimate ? '≈ ' : ''}${fmtMin(route.min)} ${mode === 'foot' ? 'пешком' : 'на авто'}`}</span></p>
            {route.estimate && <p className="hint">Сервис маршрутов сейчас недоступен, показана оценка по прямой линии с поправкой на дороги.</p>}
            {!route.estimate && mode === 'car' && <p className="hint">Время без учёта пробок.</p>}
          </>
        )}
        {distanceKm(origin, pos) > 150 && <p className="hint">Это далеко от Москвы: лучше проложить маршрут в приложении карт.</p>}
      </div>
      <p className="tool-links">
        <a href={yandexRoute(origin, pos, mode)} target="_blank" rel="noopener">Открыть в Яндекс Картах</a>
        <a href={osmRoute(origin, pos, mode)} target="_blank" rel="noopener">Открыть в OpenStreetMap</a>
      </p>
    </div>
  );
}

/* ===== E. Что рядом ===== */
function NearbyPanel({ map, p, pos }) {
  const [on, setOn] = useState(() => new Set(NEARBY_KINDS.map(k => k.id)));
  const req = useRequest(signal => fetchNearby(pos, signal), [pos.lat, pos.lng], true);
  const items = req.status === 'ok' ? req.data : [];
  const toggle = id => setOn(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  useEffect(() => {
    if (!map || req.status !== 'ok') return;
    const g = L.layerGroup().addTo(map);
    L.circle(ll(pos), { radius: 800, className: 'kv-walk', interactive: false }).addTo(g);
    items.filter(i => on.has(i.kind)).forEach(i => {
      const k = NEARBY_KINDS.find(x => x.id === i.kind);
      const tip = document.createElement('span');             // textContent: названия из OSM нельзя вставлять как HTML
      tip.textContent = `${k.one}${i.name ? ': ' + i.name : ''} · ${fmtKm(i.km)}`;
      L.circleMarker([i.lat, i.lng], { radius: 7, color: '#fff', weight: 2, fillColor: k.color, fillOpacity: 1 }).bindTooltip(tip).addTo(g);
    });
    return () => g.remove();
  }, [map, req.status, items, on]);   // eslint-disable-line react-hooks/exhaustive-deps

  const byKind = id => items.filter(i => i.kind === id);
  return (
    <div className="tool-body">
      <div className="tool-chips" role="group" aria-label="Что показывать на карте">
        {NEARBY_KINDS.map(k => (
          <button key={k.id} type="button" className={'fx-chip' + (on.has(k.id) ? ' is-on' : '')} aria-pressed={on.has(k.id)} onClick={() => toggle(k.id)}>
            <i className="dot" style={{ background: k.color }} aria-hidden="true" />{`${k.label} · ${byKind(k.id).length}`}
          </button>
        ))}
      </div>
      <div className="tool-out" role="status" aria-live="polite">
        {req.status === 'loading' && <p className="muted">Ищем рядом с домом…</p>}
        {req.status === 'error' && <p className="muted">Не удалось получить данные OpenStreetMap. Попробуйте позже: сервис бесплатный и иногда перегружен.</p>}
        {req.status === 'ok' && (
          <ul className="near-list">
            {NEARBY_KINDS.map(k => {
              const first = byKind(k.id)[0];
              return (
                <li key={k.id}>
                  <b>{k.label}</b>
                  {first
                    ? <span>{`${first.name || 'без названия'}: ${fmtKm(first.km)}, ≈ ${fmtMin(walkMin(first.km))} пешком`}</span>
                    : <span className="muted">{`в радиусе ${fmtKm(k.r / 1000)} ничего не найдено`}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="hint">Данные © участники OpenStreetMap. Пунктирный круг — 800 м (около 10 минут пешком).</p>
    </div>
  );
}

/* ===== панель выбранного объекта ===== */
export function PropertyTools({ map, item, me }) {
  const { p, pos, sqm } = item;
  const [tab, setTab] = useState('route');
  return (
    <section className="map-tools panel" aria-labelledby="tools-title">
      <div className="tools-head">
        <div>
          <h2 id="tools-title">{p.title}</h2>
          <p className="muted">{`${p.district}, ${p.address} · ${D.formatPrice(p.price)} · ${new Intl.NumberFormat('ru-RU').format(sqm)} ₽ за м²`}</p>
          {pos.approx && <p className="hint">Точное положение не задано, показан центр района.</p>}
        </div>
        <div className="seg" role="group" aria-label="Инструмент">
          <button type="button" aria-pressed={tab === 'route'} onClick={() => setTab('route')}>Маршрут</button>
          <button type="button" aria-pressed={tab === 'nearby'} onClick={() => setTab('nearby')}>Что рядом</button>
        </div>
      </div>
      {tab === 'route' ? <RoutePanel map={map} p={p} pos={pos} me={me} /> : <NearbyPanel map={map} p={p} pos={pos} />}
    </section>
  );
}
