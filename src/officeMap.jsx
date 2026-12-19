// Мини-карта офиса для страницы «Контакты» (Leaflet + OpenStreetMap)
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { OFFICE, TILES, ATTRIBUTION, yandexPoint, osmPoint } from './geo.js';

export function OfficeMap() {
  const el = useRef(null);
  useEffect(() => {
    const m = L.map(el.current, { center: [OFFICE.lat, OFFICE.lng], zoom: 16, scrollWheelZoom: true, zoomSnap: .5, zoomDelta: .5, wheelPxPerZoomLevel: 90 });
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
    const pin = document.createElement('span');
    pin.className = 'kv-pin';
    pin.textContent = 'Квадрат';
    L.marker([OFFICE.lat, OFFICE.lng], {
      icon: L.divIcon({ html: pin, className: 'kv-pin-wrap', iconSize: [0, 0], iconAnchor: [0, 0] }),
      title: `${OFFICE.name}, ${OFFICE.address}`, alt: `${OFFICE.name}, ${OFFICE.address}`, keyboard: false
    }).addTo(m);
    const box = m.getContainer(), stop = e => e.preventDefault();
    ['gesturestart', 'gesturechange'].forEach(t => box.addEventListener(t, stop));
    return () => m.remove();
  }, []);
  return (
    <div className="office-map">
      <div ref={el} className="kv-map" role="region" aria-label={`Карта: ${OFFICE.name}, Москва, ${OFFICE.address}`} />
      <p className="tool-links">
        <a href={yandexPoint(OFFICE)} target="_blank" rel="noopener">Открыть в Яндекс Картах</a>
        <a href={osmPoint(OFFICE)} target="_blank" rel="noopener">Открыть в OpenStreetMap</a>
      </p>
    </div>
  );
}
