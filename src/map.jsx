// 15. Карта объектов: настоящая карта (Leaflet + OpenStreetMap), метки с ценами, район → объекты.
// Фичи на React поверх карты:
//   A. «Рядом со мной»      — геолокация, расстояния до объектов
//   B. «Поиск в радиусе»    — центр по клику (его можно перетащить), ползунок радиуса, фильтр объектов
//   C. «₽ за м²»            — тепловая раскраска меток от зелёного к красному
//   D. «Маршрут»            — от офиса или от вас, на авто и пешком (см. mapTools.jsx)
//   E. «Что рядом»          — метро, школы, парки, магазины в радиусе 0,8–1,5 км (см. mapTools.jsx)
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import * as D from './data.js';
import { PropertyCard } from './cards.jsx';
import { PropertyTools } from './mapTools.jsx';
import { useProperties, plural, toast, reduceMotion } from './store.js';
import { MOSCOW, TILES, ATTRIBUTION, coordsOf, distanceKm, fmtKm, shortPrice, shortSqm, heat } from './geo.js';

const CATS = [['', 'Все типы'], ...Object.entries(D.CATEGORIES).map(([k, v]) => [k, k === 'flat' ? 'Квартиры' : v])];
const word = n => `${n} ${plural(n, ['объект', 'объекта', 'объектов'])}`;
const ll = pos => [pos.lat, pos.lng];

function MiniCard({ i }) {
  const { p, sqm } = i, url = `product.html?id=${encodeURIComponent(p.id)}`;
  return (
    <div className="map-mini">
      <img src={`images/${p.image}-480.webp`} width="480" height="336" alt="" loading="lazy" />
      <div className="map-mini-body">
        <a className="map-mini-title" href={url}>{p.title}</a>
        <span className="map-mini-meta">{`${p.district}, ${p.address}`}</span>
        <strong>{D.formatPrice(p.price)}</strong>
        <span className="map-mini-meta">{`${new Intl.NumberFormat('ru-RU').format(sqm)} ₽ за м² · ${p.area} м²`}</span>
        <a className="btn btn-sm" href={url}>Подробнее</a>
      </div>
    </div>
  );
}

export function DistrictMap() {
  const all = useProperties();
  const [cat, setCat] = useState('');
  const [sel, setSel] = useState('');
  const [mode, setMode] = useState('price');             // 'price' | 'sqm'
  const [activeId, setActiveId] = useState('');
  const [me, setMe] = useState(null);                     // {lat, lng, acc}
  const [locating, setLocating] = useState(false);
  const [area, setArea] = useState({ on: false, center: null, km: 5 });
  const [map, setMap] = useState(null);
  const [tileFail, setTileFail] = useState(false);
  const mapEl = useRef(null), markers = useRef(new Map()), popupRef = useRef(null), pickRef = useRef(() => {});
  const popupEl = useMemo(() => document.createElement('div'), []);

  /* ----- данные ----- */
  const items = useMemo(() => all.filter(p => !cat || p.category === cat).map(p => ({ p, pos: coordsOf(p), sqm: D.pricePerSqm(p) })), [all, cat]);
  const placed = useMemo(() => items.filter(i => i.pos), [items]);
  const groups = useMemo(() => {
    const m = new Map();
    items.forEach(i => { if (!m.has(i.p.district)) m.set(i.p.district, []); m.get(i.p.district).push(i); });
    return m;
  }, [items]);
  const names = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'ru'));
  const origin = area.on && area.center ? area.center : me;
  const withDist = list => list.map(i => ({ ...i, km: origin && i.pos ? distanceKm(origin, i.pos) : null }));
  const inArea = useMemo(() => area.on && area.center ? new Set(placed.filter(i => distanceKm(area.center, i.pos) <= area.km).map(i => i.p.id)) : null, [area, placed]);
  const activeItem = placed.find(i => i.p.id === activeId) || null;

  const view = useMemo(() => {
    const byKm = (a, b) => a.km - b.km;
    if (area.on && area.center) {
      const list = withDist(placed).filter(i => inArea.has(i.p.id)).sort(byKm);
      return { key: 'area', title: `В радиусе ${area.km} км: ${word(list.length)}`, list, empty: 'В этом радиусе объектов нет. Увеличьте радиус или передвиньте центр.' };
    }
    if (sel) {
      const list = withDist(groups.get(sel) || []);
      return { key: 'district', title: `${sel}: ${word(list.length)}`, list };
    }
    if (me) return { key: 'near', title: 'Ближайшие к вам', list: withDist(placed).sort(byKm).slice(0, 6) };
    return null;
  }, [area, sel, me, placed, groups, inArea]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ----- создание карты (один раз) ----- */
  useEffect(() => {
    const m = L.map(mapEl.current, { center: MOSCOW, zoom: 10, minZoom: 3, scrollWheelZoom: true, wheelPxPerZoomLevel: 90, zoomSnap: .5, zoomDelta: .5, worldCopyJump: true });
    let fails = 0;
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION })
      .on('tileerror', () => { if (++fails >= 4) setTileFail(true); })
      .on('tileload', () => { if (fails) { fails = 0; setTileFail(false); } })
      .addTo(m);
    L.control.scale({ metric: true, imperial: false }).addTo(m);
    // щипок на тачпаде (Ctrl + колесо) масштабирует карту, а не всю страницу; Safari шлёт для этого gesture-события
    const box = m.getContainer(), stop = e => e.preventDefault();
    ['gesturestart', 'gesturechange'].forEach(t => box.addEventListener(t, stop));
    popupRef.current = L.popup({ maxWidth: 300, minWidth: 240, offset: [0, -34], autoPanPadding: [24, 24] });
    setMap(m);
    return () => { m.remove(); setMap(null); };
  }, []);

  /* ----- перелёт и подгонка вида ----- */
  const move = (pos, zoom) => { if (!map) return; reduceMotion() ? map.setView(ll(pos), zoom) : map.flyTo(ll(pos), zoom, { duration: .8 }); };
  const fit = list => {
    if (!map || !list.length) return;
    if (list.length === 1) { move(list[0].pos, 14); return; }
    map.fitBounds(L.latLngBounds(list.map(i => ll(i.pos))), { padding: [48, 48], maxZoom: 15, animate: !reduceMotion() });
  };
  useEffect(() => { if (map) fit(placed); }, [map, cat, placed.length]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ----- выбор объекта: открыть всплывающую карточку ----- */
  const pick = (id, fly) => {
    const i = placed.find(x => x.p.id === id);
    setActiveId(id);
    if (!i || !map) return;
    popupRef.current.setLatLng(ll(i.pos)).setContent(popupEl).openOn(map);
    if (fly) move(i.pos, Math.max(map.getZoom(), 14));
  };
  pickRef.current = pick;

  /* ----- метки ----- */
  useEffect(() => {
    if (!map) return;
    const group = L.layerGroup().addTo(map), byId = new Map();
    const vals = placed.map(i => i.sqm), lo = Math.min(...vals), hi = Math.max(...vals);
    placed.forEach(({ p, pos, sqm }) => {
      const pin = document.createElement('span');
      pin.className = 'kv-pin' + (pos.approx ? ' is-approx' : '');
      pin.textContent = mode === 'sqm' ? shortSqm(sqm) : shortPrice(p.price);
      if (mode === 'sqm') pin.style.setProperty('--pin', heat(hi > lo ? (sqm - lo) / (hi - lo) : .5));
      const icon = L.divIcon({ html: pin, className: 'kv-pin-wrap', iconSize: [0, 0], iconAnchor: [0, 0] });
      const label = `${p.title}, ${D.formatPrice(p.price)}`;
      const marker = L.marker(ll(pos), { icon, title: label, alt: label, keyboard: true, riseOnHover: true }).addTo(group);
      marker.on('click', () => pickRef.current(p.id, false));
      byId.set(p.id, marker);
    });
    markers.current = byId;
    return () => group.remove();
  }, [map, placed, mode]);

  // активная метка и метки вне радиуса — только классами, чтобы не пересоздавать элементы (фокус с клавиатуры не теряется)
  useEffect(() => {
    markers.current.forEach((m, id) => {
      const el = m.getElement();
      if (!el) return;
      el.classList.toggle('is-active', id === activeId);
      el.classList.toggle('is-dim', !!inArea && !inArea.has(id));
      m.setZIndexOffset(id === activeId ? 1000 : 0);
    });
  }, [map, placed, mode, activeId, inArea]);

  /* ----- B. радиус: клик по карте задаёт центр ----- */
  useEffect(() => {
    if (!map || !area.on) return;
    const onClick = e => setArea(a => ({ ...a, center: { lat: e.latlng.lat, lng: e.latlng.lng } }));
    map.on('click', onClick);
    map.getContainer().classList.add('is-picking');
    return () => { map.off('click', onClick); map.getContainer().classList.remove('is-picking'); };
  }, [map, area.on]);

  useEffect(() => {
    if (!map || !area.on || !area.center) return;
    const c = ll(area.center);
    const circle = L.circle(c, { radius: area.km * 1000, className: 'kv-radius', interactive: false }).addTo(map);
    const pin = L.marker(c, {
      draggable: true, keyboard: false, title: 'Центр поиска: перетащите',
      icon: L.divIcon({ className: 'kv-center', html: '<span></span>', iconSize: [24, 24], iconAnchor: [12, 12] })
    }).addTo(map);
    pin.on('drag', () => circle.setLatLng(pin.getLatLng()));
    pin.on('dragend', () => { const p = pin.getLatLng(); setArea(a => ({ ...a, center: { lat: p.lat, lng: p.lng } })); });
    return () => { circle.remove(); pin.remove(); };
  }, [map, area.on, area.center, area.km]);

  const fitArea = (center, km) => map && center && map.fitBounds(L.latLng(ll(center)).toBounds(km * 2200), { padding: [16, 16], animate: !reduceMotion() });
  const toggleArea = () => setArea(a => a.on ? { ...a, on: false, center: null } : { ...a, on: true });
  const setKm = km => { setArea(a => ({ ...a, km })); fitArea(area.center, km); };
  // первый выбранный центр: подгоняем вид под круг
  const firstCenter = useRef(false);
  useEffect(() => {
    if (!area.center) { firstCenter.current = false; return; }
    if (!firstCenter.current) { firstCenter.current = true; fitArea(area.center, area.km); }
  }, [area.center]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ----- A. геолокация ----- */
  useEffect(() => {
    if (!map || !me) return;
    const g = L.layerGroup().addTo(map);
    if (me.acc && me.acc < 5000) L.circle(ll(me), { radius: me.acc, className: 'kv-acc', interactive: false }).addTo(g);
    L.marker(ll(me), { icon: L.divIcon({ className: 'kv-me', html: '<span></span>', iconSize: [20, 20], iconAnchor: [10, 10] }), title: 'Вы здесь', keyboard: false }).addTo(g);
    return () => g.remove();
  }, [map, me]);

  // «Убрать мою точку» не сбрасывает последнее определённое положение: если повторное определение не удалось, берём его
  const lastFix = useRef(null);
  const getFix = opts => new Promise((ok, fail) => navigator.geolocation.getCurrentPosition(ok, fail, opts));
  const showFix = m => {
    setMe(m);
    const near = placed.map(i => ({ i, km: distanceKm(m, i.pos) })).sort((a, b) => a.km - b.km);
    if (!near.length) return;
    if (near[0].km > 200) { toast(`Вы далеко от Москвы: до ближайшего объекта ${fmtKm(near[0].km)}.`); return; }
    map.fitBounds(L.latLngBounds([ll(m), ...near.slice(0, 3).map(x => ll(x.i.pos))]), { padding: [56, 56], maxZoom: 15, animate: !reduceMotion() });
  };
  const locate = async () => {
    if (!navigator.geolocation) { toast('Браузер не поддерживает геолокацию.'); return; }
    if (!window.isSecureContext) { toast('Геолокация работает только на сайтах по https:// и на localhost.'); return; }
    setLocating(true);
    try {
      let pos;
      try { pos = await getFix({ enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }); }
      catch (err) {
        if (err.code === 1) throw err;
        pos = await getFix({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });   // вторая попытка: точный режим (GPS / Wi-Fi)
      }
      const m = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
      lastFix.current = m; showFix(m);
    } catch (err) {
      if (err.code !== 1 && lastFix.current) { showFix(lastFix.current); toast('Новое положение определить не удалось, показано последнее известное.'); }
      else toast(err.code === 1 ? 'Доступ к геолокации запрещён. Разрешите его для этого сайта в настройках браузера.'
        : err.code === 3 ? 'Определение положения заняло слишком много времени. Попробуйте ещё раз.'
        : 'Устройство не смогло определить положение. Включите службы геолокации в системе (на Mac: Системные настройки → Конфиденциальность → Службы геолокации) и проверьте интернет.');
    } finally { setLocating(false); }
  };

  const choose = d => {
    const next = sel === d ? '' : d;
    setSel(next);
    fit(next ? groups.get(next).filter(i => i.pos) : placed);
  };

  /* ----- список справа ----- */
  const side = useMemo(() => {
    const list = withDist(inArea ? placed.filter(i => inArea.has(i.p.id)) : placed);
    return origin ? list.sort((a, b) => a.km - b.km) : list.sort((a, b) => a.p.price - b.p.price);
  }, [placed, inArea, origin]);   // eslint-disable-line react-hooks/exhaustive-deps
  const noPos = items.length - placed.length;
  const vals = placed.map(i => i.sqm);

  return (
    <>
      <div className="map-toolbar">
        <div className="field map-filter"><label htmlFor="map-cat">Тип объекта</label>
          <select id="map-cat" value={cat} onChange={e => { setCat(e.target.value); setSel(''); setActiveId(''); }}>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="map-ctl">
          <span className="map-ctl-label" id="map-mode-label">Подписи на метках</span>
          <div className="seg" role="group" aria-labelledby="map-mode-label">
            <button type="button" aria-pressed={mode === 'price'} onClick={() => setMode('price')}>Цена</button>
            <button type="button" aria-pressed={mode === 'sqm'} onClick={() => setMode('sqm')}>₽ за м²</button>
          </div>
        </div>
        <button className={'btn btn-outline btn-sm' + (area.on ? ' is-on' : '')} type="button" aria-pressed={area.on} onClick={toggleArea}>◎ Поиск в радиусе</button>
        <button className="btn btn-outline btn-sm" type="button" onClick={locate} disabled={locating}>{locating ? 'Определяем…' : '⌖ Рядом со мной'}</button>
        {me && <button className="btn btn-outline btn-sm" type="button" onClick={() => setMe(null)}>Убрать мою точку</button>}
      </div>

      {area.on && (
        <div className="map-radius panel" role="group" aria-label="Поиск в радиусе">
          <div className="field"><label htmlFor="map-km">{`Радиус: ${area.km} км`}</label>
            <input id="map-km" type="range" min="1" max="50" step="1" value={area.km} onChange={e => setKm(Number(e.target.value))} /></div>
          <button className="btn btn-outline btn-sm" type="button" disabled={!me} onClick={() => setArea(a => ({ ...a, center: { lat: me.lat, lng: me.lng } }))}>Центр: моё положение</button>
          <p className="hint" role="status">{area.center ? 'Центр можно перетащить. Объекты вне радиуса на карте бледные.' : 'Нажмите на карту, чтобы выбрать центр поиска.'}</p>
        </div>
      )}

      <div className="map-layout">
        <div className="map-stage">
          <div ref={mapEl} className="kv-map" role="region" aria-label="Карта объектов. Список тех же объектов доступен рядом с картой" />
          {tileFail && <p className="map-warn" role="status">Не удалось загрузить подложку карты. Метки работают, проверьте подключение к интернету.</p>}
          {mode === 'sqm' && vals.length > 0 && (
            <div className="map-legend" aria-label="Шкала цены за квадратный метр">
              <span>{shortSqm(Math.min(...vals))}</span><i aria-hidden="true" /><span>{shortSqm(Math.max(...vals))}</span>
            </div>
          )}
        </div>
        <aside className="map-side" aria-labelledby="map-side-title">
          <h2 id="map-side-title">{`На карте: ${word(side.length)}`}</h2>
          <ul>
            {side.map(i => (
              <li key={i.p.id}>
                <button type="button" aria-pressed={i.p.id === activeId} onClick={() => pick(i.p.id, true)}>
                  <span className="ms-title">{i.p.title}</span>
                  <span className="ms-meta">{`${i.p.district} · ${shortPrice(i.p.price)}${i.km != null ? ' · ' + fmtKm(i.km) : ''}`}</span>
                </button>
              </li>
            ))}
          </ul>
          {noPos > 0 && <p className="hint">{`Без координат: ${word(noPos)}. Они есть в списке районов ниже.`}</p>}
        </aside>
      </div>

      {activeItem && <PropertyTools key={activeItem.p.id} map={map} item={activeItem} me={me} />}

      <div className="map-list" role="group" aria-label="Список районов">
        {names.length ? names.map(d => (
          <button key={d} type="button" className={'fx-chip' + (d === sel ? ' is-on' : '')} aria-pressed={d === sel} onClick={() => choose(d)}>{`${d} · ${groups.get(d).length}`}</button>
        )) : <p className="muted">В этой категории пока нет объектов.</p>}
      </div>

      {view && (
        <section className="map-result" aria-live="polite" aria-labelledby="map-sel">
          <h2 id="map-sel">{view.title}</h2>
          {view.key === 'district' && view.list.length > 0 && (
            <p className="muted">{`Цены: от ${D.formatPrice(Math.min(...view.list.map(i => i.p.price)))} до ${D.formatPrice(Math.max(...view.list.map(i => i.p.price)))}. `}
              <a href={'catalog.html?q=' + encodeURIComponent(sel)}>Открыть в каталоге</a></p>
          )}
          {view.list.length === 0 && <p className="muted">{view.empty}</p>}
          <div className="grid">{view.list.map(i => (
            <div key={i.p.id} className="map-result-item">
              {i.km != null && <p className="map-dist">{`${fmtKm(i.km)} ${area.on ? 'от центра' : 'от вас'}`}</p>}
              <PropertyCard p={i.p} />
            </div>
          ))}</div>
        </section>
      )}
      {!view && names.length > 0 && <p className="hint" role="status">Нажмите на метку, район или «Рядом со мной», чтобы увидеть объекты.</p>}

      {activeItem && createPortal(<MiniCard i={activeItem} />, popupEl)}
    </>
  );
}
