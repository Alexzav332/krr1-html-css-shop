// 9. Сравнение объектов: кнопка на карточке, плавающая панель и таблица со сравнением до 3 объектов
import { useState } from 'react';
import * as D from './data.js';
import { useProperties, useStore, compareStore, toggleCompare, clearCompare, COMPARE_MAX } from './store.js';

export function CompareButton({ p }) {
  const on = useStore(compareStore, s => s.ids.includes(p.id));
  return (
    <button className="btn btn-sm btn-cmp" type="button" aria-pressed={on}
      aria-label={(on ? 'Убрать из сравнения: ' : 'Добавить к сравнению: ') + p.title} onClick={() => toggleCompare(p.id)}>
      {on ? '✓ В сравнении' : '⇄ Сравнить'}
    </button>
  );
}

// панель внизу экрана: видна на любой странице, пока что-то выбрано
export function CompareBar() {
  const key = useStore(compareStore, s => s.ids.join(','));
  const all = useProperties();
  if (!key || location.pathname.endsWith('compare.html')) return null;
  const items = key.split(',').map(id => all.find(p => p.id === id)).filter(Boolean);
  const ready = items.length >= 2;
  return (
    <aside className="cmp-bar" aria-label="Сравнение объектов">
      <ul className="cmp-bar-list">
        {items.map(p => (
          <li key={p.id}>
            <img src={`images/${p.image}-480.webp`} alt="" width="44" height="32" />
            <span>{p.title}</span>
            <button type="button" className="icon-btn cmp-x" aria-label={'Убрать из сравнения: ' + p.title} onClick={() => toggleCompare(p.id)}>×</button>
          </li>
        ))}
      </ul>
      <div className="cmp-bar-actions">
        {ready ? <a className="btn btn-sm" href="compare.html">{`Сравнить (${items.length})`}</a>
          : <span className="muted cmp-hint">Добавьте ещё объект, чтобы сравнить</span>}
        <button type="button" className="btn btn-outline btn-sm" onClick={clearCompare}>Очистить</button>
      </div>
    </aside>
  );
}

const sqm = p => p.pricePerSqm || D.pricePerSqm(p);
// [название, значение, как показать, что считать лучшим]
const ROWS = [
  ['Цена', p => p.price, D.formatPrice, 'min'],
  ['Цена за м²', sqm, D.formatPrice, 'min'],
  ['Площадь', p => p.area, v => v + ' м²', 'max'],
  ['Комнат', p => p.rooms, v => (v === 0 ? 'Студия' : String(v)), null],
  ['Этаж', p => (p.category === 'house' ? 'Этажей: ' + p.floors : p.floor + ' из ' + p.floors), v => v, null],
  ['Год постройки', p => p.year, String, 'max'],
  ['Район', p => p.district, v => v, null],
  ['Тип', p => D.CATEGORIES[p.category], v => v, null]
];

export function ComparePage() {
  const all = useProperties();
  const key = useStore(compareStore, s => s.ids.join(','));
  const [onlyDiff, setOnlyDiff] = useState(false);
  const items = key ? key.split(',').map(id => all.find(p => p.id === id)).filter(Boolean) : [];

  if (items.length < 2) {
    return (
      <div className="empty">
        <p>{items.length ? 'Добавьте ещё хотя бы один объект.' : 'Здесь появится сравнение объектов.'} {`Нажмите «⇄ Сравнить» на карточках (до ${COMPARE_MAX} объектов).`}</p>
        <a className="btn" href="catalog.html">Перейти в каталог</a>
      </div>
    );
  }
  const cheapest = items.reduce((a, b) => (a.price <= b.price ? a : b));
  const biggest = items.reduce((a, b) => (a.area >= b.area ? a : b));
  const rows = ROWS.map(([label, get, show, best]) => {
    const vals = items.map(get), same = vals.every(v => v === vals[0]);
    const target = best && !same ? (best === 'min' ? Math.min(...vals) : Math.max(...vals)) : null;
    return { label, vals, show, same, target };
  }).filter(r => !(onlyDiff && r.same));

  return (
    <>
      <p className="compare-summary" role="status">
        {`Дешевле всего: «${cheapest.title}». Больше всего места: «${biggest.title}» (${biggest.area} м²).`}
      </p>
      <label className="check compare-toggle">
        <input type="checkbox" checked={onlyDiff} onChange={e => setOnlyDiff(e.target.checked)} />
        <span>Показывать только отличия</span>
      </label>
      <div className="table-wrap">
        <table className="compare-table">
          <caption className="visually-hidden">Сравнение выбранных объектов</caption>
          <thead>
            <tr>
              <td />
              {items.map(p => (
                <th key={p.id} scope="col">
                  <img src={`images/${p.image}-480.webp`} alt="" width="160" height="112" loading="lazy" />
                  <a href={'product.html?id=' + encodeURIComponent(p.id)}>{p.title}</a>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => toggleCompare(p.id)}>Убрать</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.label} className={r.same ? '' : 'is-diff'}>
                <th scope="row">{r.label}</th>
                {r.vals.map((v, i) => (
                  <td key={i} className={r.target !== null && v === r.target ? 'is-best' : ''}>
                    {r.show(v)}{r.target !== null && v === r.target && <span className="visually-hidden"> (лучшее значение)</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">Зелёным отмечено лучшее значение: ниже цена, больше площадь, новее дом.</p>
      <div className="btn-row">
        <button className="btn" type="button" data-open-request="" data-topic="Покупка">Получить консультацию по выбранным</button>
        <button className="btn btn-outline" type="button" onClick={clearCompare}>Очистить сравнение</button>
      </div>
    </>
  );
}
