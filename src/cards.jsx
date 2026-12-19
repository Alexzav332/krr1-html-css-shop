// Карточка объекта: карусель фото, кнопка избранного, цена и бейдж статуса
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as D from './data.js';
import { appStore, useStore, toggleFavorite, reduceMotion } from './store.js';
import { CompareButton } from './compare.jsx';

// p.images (если задано) или основное фото + 3 дополнительных (-g1, -g2, -g3)
export const galleryOf = p => (p.images && p.images.length) ? p.images : [p.image, p.image + '-g1', p.image + '-g2', p.image + '-g3'];

/* ===== 3. Избранное: сердечко (работает только после входа в кабинет) ===== */
export function FavButton({ p, label, inline = false }) {
  const favs = useStore(appStore, s => s.user && s.user.favorites);
  const on = !!(favs && favs.includes(p.id));
  return (
    <button className={'fav-btn' + (inline ? ' fav-inline' : '')} type="button" aria-pressed={on}
      aria-label={(on ? 'Убрать из избранного: ' : 'Добавить в избранное: ') + p.title}
      onClick={() => toggleFavorite(p.id)}>
      {(on ? '♥' : '♡') + (label ? ' ' + (on ? 'В избранном' : label) : '')}
    </button>
  );
}

// карусель: свайп на телефоне, стрелки и точки на десктопе
export function Gallery({ p, sizes, eager = false, href, onChange, ref }) {
  const names = galleryOf(p);
  const track = useRef(null);
  const [cur, setCur] = useState(0);
  const behavior = () => (reduceMotion() ? 'auto' : 'smooth');

  useImperativeHandle(ref, () => ({
    goTo: i => track.current.scrollTo({ left: i * track.current.clientWidth, behavior: behavior() })
  }), []);
  useEffect(() => { onChange && onChange(cur); }, [cur]);

  const sync = () => {
    const t = track.current;
    setCur(Math.max(0, Math.min(names.length - 1, Math.round(t.scrollLeft / (t.clientWidth || 1)))));
  };
  const go = d => track.current.scrollBy({ left: d * track.current.clientWidth, behavior: behavior() });

  return (
    <div className="gallery" role="group" aria-roledescription="карусель" aria-label={'Фотографии: ' + p.title}>
      <div className="g-track" ref={track} onScroll={sync}>
        {names.map((n, i) => {
          const img = (
            <img src={`images/${n}-800.webp`} srcSet={`images/${n}-480.webp 480w, images/${n}-800.webp 800w`} sizes={sizes}
              width="800" height="560" loading={i > 0 || !eager ? 'lazy' : 'eager'} decoding="async"
              alt={i === 0 ? `${p.title}, ${p.district} — внешний вид` : `${p.title} — фото ${i + 1} из ${names.length}`} />
          );
          return href
            ? <a key={n} className="g-slide" href={href} tabIndex={-1} aria-hidden="true">{img}</a>
            : <div key={n} className="g-slide">{img}</div>;
        })}
      </div>
      <button className="g-btn g-prev" type="button" aria-label="Предыдущее фото" hidden={cur === 0} onClick={() => go(-1)}>‹</button>
      <button className="g-btn g-next" type="button" aria-label="Следующее фото" hidden={cur === names.length - 1} onClick={() => go(1)}>›</button>
      <div className="g-dots" aria-hidden="true">{names.map((n, i) => <i key={n} className={i === cur ? 'on' : ''} />)}</div>
    </div>
  );
}

export function StatusBadge({ p }) {
  const status = D.getStatus(p);
  return status ? <span className={'badge badge-' + status.kind}>{status.text}</span> : null;
}

export function PropertyCard({ p }) {
  const url = `product.html?id=${encodeURIComponent(p.id)}`;
  return (
    <article className="card">
      <div className="card-media">
        <Gallery p={p} sizes="(min-width: 1180px) 270px, (min-width: 640px) 33vw, 100vw" href={url} />
        <StatusBadge p={p} />
        <FavButton p={p} />
      </div>
      <div className="card-body">
        <span className="card-cat">{D.CATEGORIES[p.category] + ' · ' + D.roomsLabel(p)}</span>
        <h3><a href={url}>{p.title}</a></h3>
        <p className="card-text">{D.makeShortDescription(p)}</p>
        <div className="price-row">
          <span className="price">{D.formatPrice(p.price)}</span>
          {p.oldPrice > p.price && <span className="price-old"><span className="visually-hidden">Старая цена: </span>{D.formatPrice(p.oldPrice)}</span>}
        </div>
        <div className="card-actions">
          <a className="btn btn-outline btn-sm" href={url}>Подробнее</a>
          <button className="btn btn-sm" type="button" data-open-request="" data-property-id={p.id}>Оставить заявку</button>
          <CompareButton p={p} />
        </div>
      </div>
    </article>
  );
}
