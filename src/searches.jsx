// 11. Сохранённые поиски: подписка на фильтры каталога, счётчик новых объектов в шапке и вкладка «Подписки» в кабинете
import { useMemo } from 'react';
import { filterProperties, hasFilters, describeFilters, filtersToQuery } from './filters.js';
import { useProperties, useStore, searchesStore, addSearch, removeSearch, markSearchSeen, toast } from './store.js';

// сколько объектов, подходящих под подписки, появилось с тех пор, как пользователь их «видел»
export function useNewMatches() {
  const list = useStore(searchesStore, s => s.list);
  const all = useProperties();
  return useMemo(() => list.reduce((sum, s) => sum + filterProperties(all, s.f).filter(p => !s.seen.includes(p.id)).length, 0), [list, all]);
}

export function SaveSearchButton({ f, matches }) {
  const list = useStore(searchesStore, s => s.list);
  if (!hasFilters(f)) return null;
  const key = filtersToQuery({ ...f, sort: '' });
  const saved = list.some(s => s.key === key);
  const save = () => {
    if (saved) { toast('Вы уже следите за этим поиском.', { href: 'account.html#searches', text: 'Мои подписки' }); return; }
    addSearch({ id: String(Date.now()), key, name: describeFilters(f), f: { ...f, sort: '' }, seen: matches.map(p => p.id) });
    toast('Подписка сохранена. Покажем, когда появятся новые объекты.', { href: 'account.html#searches', text: 'Мои подписки' });
  };
  return (
    <button className={'btn btn-outline btn-sm' + (saved ? ' is-on' : '')} type="button" aria-pressed={saved} onClick={save}>
      {saved ? '🔔 Вы следите за этим поиском' : '🔔 Следить за такими объектами'}
    </button>
  );
}

export function SearchesTab() {
  const list = useStore(searchesStore, s => s.list);
  const all = useProperties();
  if (!list.length) {
    return <div className="empty"><p>Подписок пока нет. В каталоге задайте фильтры и нажмите «Следить за такими объектами».</p><a className="btn" href="catalog.html">Перейти в каталог</a></div>;
  }
  return (
    <div>
      <p className="muted">Мы запоминаем фильтры и показываем, сколько новых объектов с тех пор появилось. Подписки хранятся в этом браузере.</p>
      {list.map(s => {
        const matches = filterProperties(all, s.f), fresh = matches.filter(p => !s.seen.includes(p.id));
        return (
          <article className="panel search-item" key={s.id}>
            <div>
              <h3>{s.name}</h3>
              <p className="muted">{`Подходит объектов: ${matches.length}`}{fresh.length > 0 && <strong className="search-new">{` · новых: ${fresh.length}`}</strong>}</p>
              {fresh.length > 0 && <ul className="chips">{fresh.map(p => <li key={p.id}><a href={'product.html?id=' + encodeURIComponent(p.id)}>{p.title}</a></li>)}</ul>}
            </div>
            <div className="btn-row">
              <a className="btn btn-sm" href={'catalog.html?' + s.key}>Открыть в каталоге</a>
              {fresh.length > 0 && <button className="btn btn-sm btn-outline" type="button" onClick={() => markSearchSeen(s.id, matches.map(p => p.id))}>Отметить просмотренным</button>}
              <button className="btn btn-sm btn-outline btn-danger-outline" type="button" onClick={() => removeSearch(s.id)}>Отписаться</button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
