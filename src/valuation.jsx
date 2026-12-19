// 13. Оценка вашей квартиры: ориентировочный диапазон цены по району, площади, этажу, году и состоянию
import { useMemo, useState } from 'react';
import * as D from './data.js';
import { useProperties, openRequestDialog } from './store.js';

// базовая цена за м² по районам (₽), ориентировочная
export const BASE_SQM = { 'Пресненский': 520000, 'Арбат': 540000, 'Хамовники': 470000, 'Тверской': 600000, 'Хорошёвский': 360000,
  'Сокольники': 360000, 'ЗИЛ': 410000, 'Строгино': 265000, 'Митино': 235000, 'Другой район Москвы': 250000 };
const COND = { 'Требуется ремонт': .88, 'Косметический ремонт': .96, 'Хорошее состояние': 1, 'Дизайнерский ремонт': 1.07 };
const SPREAD = .07;

export function estimate({ district, area, rooms, floor, floors, year, cond }) {
  const base = BASE_SQM[district];
  const fFloor = floor === 1 ? .93 : floor === floors && floors > 1 ? .95 : 1;
  const fRooms = rooms === 0 ? 1.05 : rooms === 1 ? 1.03 : rooms === 2 ? 1 : rooms === 3 ? .98 : .96;
  const fYear = year >= 2015 ? 1.06 : year >= 2000 ? 1 : year >= 1960 ? .93 : .97;
  const perSqm = base * fFloor * fRooms * fYear * COND[cond];
  const mid = perSqm * area;
  return { perSqm: Math.round(perSqm), low: Math.round(mid * (1 - SPREAD)), mid: Math.round(mid), high: Math.round(mid * (1 + SPREAD)) };
}

const num = (v, d) => (v === '' || isNaN(Number(v)) ? d : Number(v));

export function Valuation() {
  const all = useProperties();
  const [f, setF] = useState({ district: 'Хамовники', area: '54', rooms: '2', floor: '5', floors: '12', year: '2005', cond: 'Хорошее состояние' });
  const set = e => setF(s => ({ ...s, [e.target.name]: e.target.value }));

  const area = num(f.area, 0), floors = Math.max(1, num(f.floors, 1)), floor = Math.min(floors, Math.max(1, num(f.floor, 1))), year = num(f.year, 2000);
  const valid = area >= 10 && area <= 500;
  const r = useMemo(() => valid ? estimate({ district: f.district, area, rooms: Number(f.rooms), floor, floors, year, cond: f.cond }) : null,
    [valid, f.district, area, f.rooms, floor, floors, year, f.cond]);
  const similar = all.filter(p => p.district === f.district && p.category !== 'house' && p.category !== 'commerce');
  const avgCatalog = similar.length ? Math.round(similar.reduce((s, p) => s + (p.pricePerSqm || D.pricePerSqm(p)), 0) / similar.length) : null;

  return (
    <div className="calc-grid">
      <form className="panel" noValidate onSubmit={e => e.preventDefault()} aria-label="Параметры квартиры">
        <h2>Параметры квартиры</h2>
        <div className="form-grid">
          <div className="field"><label htmlFor="v-district">Район</label>
            <select id="v-district" name="district" value={f.district} onChange={set}>{Object.keys(BASE_SQM).map(d => <option key={d}>{d}</option>)}</select></div>
          <div className="field"><label htmlFor="v-area">Площадь, м²</label>
            <input id="v-area" name="area" type="number" min="10" max="500" step="0.5" inputMode="decimal" value={f.area} onChange={set} aria-invalid={valid ? undefined : true} />
            <span className="field-error">{valid ? '' : 'Введите площадь от 10 до 500 м²'}</span></div>
          <div className="field"><label htmlFor="v-rooms">Комнат</label>
            <select id="v-rooms" name="rooms" value={f.rooms} onChange={set}><option value="0">Студия</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4 и больше</option></select></div>
          <div className="field"><label htmlFor="v-floor">Этаж</label><input id="v-floor" name="floor" type="number" min="1" max="100" value={f.floor} onChange={set} /></div>
          <div className="field"><label htmlFor="v-floors">Этажей в доме</label><input id="v-floors" name="floors" type="number" min="1" max="100" value={f.floors} onChange={set} /></div>
          <div className="field"><label htmlFor="v-year">Год постройки</label><input id="v-year" name="year" type="number" min="1800" max="2030" value={f.year} onChange={set} /></div>
          <div className="field full"><label htmlFor="v-cond">Состояние</label>
            <select id="v-cond" name="cond" value={f.cond} onChange={set}>{Object.keys(COND).map(c => <option key={c}>{c}</option>)}</select></div>
        </div>
      </form>
      <div className="panel calc-result" aria-live="polite" aria-atomic="true">
        <h2>Ориентировочная цена</h2>
        {r ? (
          <>
            <strong className="calc-big">{D.formatPrice(r.mid)}</strong>
            <p className="muted">{`Диапазон: от ${D.formatPrice(r.low)} до ${D.formatPrice(r.high)}`}</p>
            <div className="range-bar" role="img" aria-label={`Диапазон оценки ${D.formatPrice(r.low)} — ${D.formatPrice(r.high)}`}><i /><b /></div>
            <dl className="calc-list">
              <div className="calc-res"><dt>Цена за м²</dt><dd>{D.formatPrice(r.perSqm)}</dd></div>
              {avgCatalog && <div className="calc-res"><dt>Среднее в районе (наш каталог)</dt><dd>{D.formatPrice(avgCatalog)}</dd></div>}
            </dl>
            <p className="hint">Это предварительная оценка по формуле. Точную цену назовёт специалист после осмотра.</p>
            <div className="btn-row"><button className="btn" type="button" onClick={() => openRequestDialog({ topic: 'Продажа', comment: `Оценка: ${f.district}, ${f.area} м², ${f.floor}/${f.floors} эт., ${f.year} г., ${f.cond}. Ориентир ${D.formatPrice(r.mid)}.` })}>Заказать точную оценку</button></div>
          </>
        ) : <p className="muted">Введите площадь квартиры, чтобы увидеть оценку.</p>}
      </div>
    </div>
  );
}
