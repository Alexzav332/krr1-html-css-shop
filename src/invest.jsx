// 14. Доходность аренды: окупаемость и график накопленного дохода (SVG без библиотек)
import { useMemo, useState } from 'react';
import * as D from './data.js';

const MAX_YEARS = 40;
export function simulate({ price, rent, vacancy, costs, tax, growth }) {
  const net0 = rent * 12 * (1 - vacancy / 100) * (1 - costs / 100) * (1 - tax / 100);
  const cum = [0]; let payback = null;
  for (let y = 1; y <= MAX_YEARS; y++) {
    const income = net0 * Math.pow(1 + growth / 100, y - 1);
    cum.push(cum[y - 1] + income);
    if (payback === null && cum[y] >= price) payback = y - 1 + (price - cum[y - 1]) / income;   // доля года
  }
  return { net0, cum, payback, yieldPct: price ? net0 / price * 100 : 0 };
}

function Chart({ cum, price, payback }) {
  const years = Math.min(MAX_YEARS, Math.max(15, Math.ceil((payback || 30) + 3)));
  const W = 320, H = 150, L = 8, B = 20, T = 8;
  const top = Math.max(price * 1.15, cum[years]);
  const x = y => L + y / years * (W - L - 8), yy = v => H - B - v / top * (H - B - T);
  const pts = cum.slice(0, years + 1).map((v, i) => `${x(i)},${yy(v)}`).join(' ');
  return (
    <svg className="fx-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={payback ? `График накопленного дохода, окупаемость примерно через ${payback.toFixed(1)} года` : 'График накопленного дохода'}>
      <line x1={L} x2={W - 8} y1={yy(price)} y2={yy(price)} stroke="var(--muted)" strokeDasharray="4 4" />
      <text x={L + 4} y={yy(price) - 5} fontSize="9" fill="var(--muted)">стоимость объекта</text>
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
      {payback && payback <= years && <circle cx={x(payback)} cy={yy(price)} r="4.5" fill="var(--badge-new)" />}
      <line x1={L} x2={W - 8} y1={H - B} y2={H - B} stroke="var(--border)" />
      <text x={L} y={H - 5} fontSize="9" fill="var(--muted)">0</text>
      <text x={W - 8} y={H - 5} textAnchor="end" fontSize="9" fill="var(--muted)">{years} лет</text>
    </svg>
  );
}

const Num = ({ id, label, value, onChange, min = 0, max, step = 1, suffix }) => (
  <div className="field"><label htmlFor={id}>{label}{suffix ? ', ' + suffix : ''}</label>
    <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={e => onChange(e.target.value)} /></div>
);

export function Invest({ p }) {
  const [v, setV] = useState({ rent: String(Math.round(p.price * 0.0042 / 1000) * 1000), vacancy: '8', costs: '15', tax: '13', growth: '5' });
  const set = k => val => setV(s => ({ ...s, [k]: val }));
  const n = k => { const x = Number(v[k]); return isNaN(x) || x < 0 ? 0 : x; };
  const r = useMemo(() => simulate({ price: p.price, rent: n('rent'), vacancy: Math.min(100, n('vacancy')), costs: Math.min(100, n('costs')), tax: Math.min(100, n('tax')), growth: Math.min(30, n('growth')) }),
    [p.price, v.rent, v.vacancy, v.costs, v.tax, v.growth]);

  return (
    <section className="panel invest" aria-labelledby="invest-title">
      <h2 id="invest-title">Доходность аренды</h2>
      <p className="muted">Сколько принесёт объект, если сдавать его в аренду. Цифры можно менять, расчёт ориентировочный.</p>
      <div className="calc-grid">
        <div className="form-grid">
          <Num id="iv-rent" label="Аренда в месяц" suffix="₽" value={v.rent} onChange={set('rent')} step={1000} />
          <Num id="iv-vac" label="Простой" suffix="%" value={v.vacancy} onChange={set('vacancy')} max={100} />
          <Num id="iv-costs" label="Расходы" suffix="% от аренды" value={v.costs} onChange={set('costs')} max={100} />
          <Num id="iv-tax" label="Налог" suffix="%" value={v.tax} onChange={set('tax')} max={100} />
          <Num id="iv-growth" label="Рост аренды в год" suffix="%" value={v.growth} onChange={set('growth')} max={30} step={0.5} />
        </div>
        <div className="calc-result" aria-live="polite" aria-atomic="true">
          <div className="calc-monthly"><span className="muted">Доходность в год</span><strong className="calc-big">{r.yieldPct.toFixed(1).replace('.', ',')}%</strong></div>
          <dl className="calc-list">
            <div className="calc-res"><dt>Чистый доход в год</dt><dd>{D.formatPrice(Math.round(r.net0))}</dd></div>
            <div className="calc-res"><dt>Окупаемость</dt><dd>{r.payback ? r.payback.toFixed(1).replace('.', ',') + ' лет' : 'больше ' + MAX_YEARS + ' лет'}</dd></div>
          </dl>
        </div>
      </div>
      <Chart cum={r.cum} price={p.price} payback={r.payback} />
      <p className="hint">Линия показывает накопленный доход. Когда она пересекает пунктир, объект окупился.</p>
    </section>
  );
}
