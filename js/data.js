'use strict';

/* ===== Данные объектов (ПР 12: строки, числа, логические значения, объекты) ===== */
const CATEGORIES = {
  flat: 'Квартиры',
  new: 'Новостройки',
  house: 'Дома и коттеджи',
  commerce: 'Коммерческая'
};

const PROPERTIES = [
  { id: 'kv-patriarshie', category: 'flat', title: '3-комн. квартира на Патриарших', district: 'Пресненский', address: 'ул. Малая Бронная', price: 38500000, oldPrice: 41000000, area: 74.2, rooms: 3, floor: 5, floors: 9, year: 2008, image: 'obj-1', popular: true, isNew: false, isHit: false,
    description: 'Светлая квартира в тихом переулке рядом с Патриаршими прудами. Высокие потолки, раздельные комнаты, окна во двор.',
    features: ['Евроремонт', 'Два санузла', 'Охраняемый двор', 'Метро Баррикадная — 7 минут'] },
  { id: 'kv-arbat', category: 'flat', title: '2-комн. квартира на Арбате', district: 'Арбат', address: 'Староконюшенный пер.', price: 29900000, oldPrice: 0, area: 56, rooms: 2, floor: 3, floors: 6, year: 1954, image: 'obj-2', popular: false, isNew: false, isHit: true,
    description: 'Квартира в сталинском доме с авторской отделкой. Парковые виды, консьерж, развитая инфраструктура.',
    features: ['Сталинский дом', 'Консьерж', 'Дизайнерский ремонт'] },
  { id: 'kv-khamovniki', category: 'flat', title: '1-комн. квартира в Хамовниках', district: 'Хамовники', address: 'Комсомольский пр-т', price: 19800000, oldPrice: 0, area: 42, rooms: 1, floor: 8, floors: 16, year: 2016, image: 'obj-3', popular: true, isNew: false, isHit: true,
    description: 'Компактная квартира для жизни или аренды. Рядом набережная, парк Горького и три станции метро.',
    features: ['Панорамные окна', 'Подземный паркинг', 'Мебель остаётся'] },
  { id: 'kv-strogino', category: 'flat', title: '2-комн. квартира в Строгине', district: 'Строгино', address: 'ул. Таллинская', price: 14200000, oldPrice: 15100000, area: 54, rooms: 2, floor: 12, floors: 17, year: 2012, image: 'obj-4', popular: true, isNew: false, isHit: false,
    description: 'Квартира у Москвы-реки с видом на Строгинскую пойму. Школа и детский сад в пешей доступности.',
    features: ['Вид на реку', 'Два лифта', 'Детская площадка'] },
  { id: 'nb-sokolniki', category: 'new', title: '1-комн. квартира в ЖК «Сокольники Парк»', district: 'Сокольники', address: 'ул. Русаковская', price: 13700000, oldPrice: 0, area: 38, rooms: 1, floor: 14, floors: 32, year: 2027, image: 'obj-5', popular: true, isNew: true, isHit: false,
    description: 'Новый жилой комплекс комфорт-класса рядом с парком Сокольники. Сдача в 2027 году, отделка white box.',
    features: ['Отделка white box', 'Ипотека от 6%', 'Закрытый двор без машин'] },
  { id: 'nb-zil', category: 'new', title: '2-комн. квартира в ЖК «Зиларт»', district: 'ЗИЛ', address: 'Автозаводская ул.', price: 24900000, oldPrice: 0, area: 61, rooms: 2, floor: 22, floors: 40, year: 2027, image: 'obj-6', popular: true, isNew: false, isHit: true,
    description: 'Квартира бизнес-класса с видом на Москву-реку. Собственный парк, фитнес и коворкинг в доме.',
    features: ['Вид на реку', 'Фитнес в доме', 'Коворкинг', 'Подземный паркинг'] },
  { id: 'nb-mitino', category: 'new', title: 'Студия в ЖК «Митино О2»', district: 'Митино', address: 'Пятницкое ш.', price: 8900000, oldPrice: 0, area: 26, rooms: 0, floor: 9, floors: 25, year: 2026, image: 'obj-7', popular: false, isNew: true, isHit: false,
    description: 'Недорогая студия рядом с лесопарком. Подходит для первой покупки или инвестиций.',
    features: ['Рядом лесопарк', 'Готовый дом', 'Рассрочка'] },
  { id: 'nb-khoroshevo', category: 'new', title: '3-комн. квартира в ЖК «Хорошёвский»', district: 'Хорошёвский', address: 'Хорошёвское ш.', price: 31500000, oldPrice: 33900000, area: 88, rooms: 3, floor: 18, floors: 30, year: 2026, image: 'obj-8', popular: false, isNew: false, isHit: false,
    description: 'Просторная квартира с двумя спальнями и гардеробной. Скидка действует до конца месяца.',
    features: ['Гардеробная', 'Две спальни', 'Скидка до конца месяца'] },
  { id: 'house-rublevka', category: 'house', title: 'Коттедж на Рублёво-Успенском шоссе', district: 'Рублёвка', address: 'пос. Барвиха', price: 185000000, oldPrice: 0, area: 420, rooms: 7, floor: 1, floors: 3, year: 2019, image: 'obj-9', popular: true, isNew: false, isHit: true,
    description: 'Дом 420 м² на участке 25 соток с лесом и выходом к воде. Сауна, гараж на три машины, система «умный дом».',
    features: ['Участок 25 соток', 'Гараж на 3 машины', 'Сауна', 'Умный дом'] },
  { id: 'house-novaya', category: 'house', title: 'Дом в Новой Москве', district: 'Коммунарка', address: 'пос. Коммунарка', price: 21500000, oldPrice: 0, area: 180, rooms: 5, floor: 1, floors: 2, year: 2023, image: 'obj-10', popular: false, isNew: true, isHit: false,
    description: 'Современный дом в 15 минутах от метро. Закрытый посёлок, круглосуточная охрана, газ и центральная канализация.',
    features: ['Закрытый посёлок', 'Газ и канализация', 'Метро — 15 минут'] },
  { id: 'com-tverskaya', category: 'commerce', title: 'Помещение street retail на Тверской', district: 'Тверской', address: 'Тверская ул.', price: 96000000, oldPrice: 0, area: 120, rooms: 0, floor: 1, floors: 5, year: 1998, image: 'obj-11', popular: false, isNew: false, isHit: true,
    description: 'Помещение с отдельным входом и витринными окнами на первой линии. Высокий пешеходный трафик.',
    features: ['Первая линия', 'Отдельный вход', 'Витринные окна'] },
  { id: 'com-city', category: 'commerce', title: 'Офис в Москва-Сити', district: 'Пресненский', address: 'Пресненская наб.', price: 42000000, oldPrice: 45000000, area: 85, rooms: 0, floor: 24, floors: 60, year: 2015, image: 'obj-12', popular: true, isNew: false, isHit: false,
    description: 'Офис с панорамным видом в башне класса А. Готов к въезду, арендатор по желанию.',
    features: ['Класс А', 'Панорамное остекление', 'Паркинг в башне'] }
];

/* Отзывы (стартовые; новые добавляются через сервер или localStorage) */
const REVIEWS = [
  {
    "id": "r-seed-1",
    "name": "Анна Мельникова",
    "rating": 5,
    "deal": "Купила 2-комн. квартиру",
    "createdAt": "2026-10-14",
    "text": "Искали квартиру в центре почти полгода, пока не обратились в «Квадрат». Подобрали три варианта за неделю, юрист нашёл проблему в одной из квартир — мы бы сами её не заметили. Сделку закрыли без нервов."
  },
  {
    "id": "r-seed-2",
    "name": "Сергей Волков",
    "rating": 5,
    "deal": "Продал квартиру в Строгине",
    "createdAt": "2026-09-20",
    "text": "Продали квартиру за 3 недели и дороже, чем я рассчитывал. Брокер заранее предупредил обо всех этапах, ни одного неожиданного платежа."
  },
  {
    "id": "r-seed-3",
    "name": "Екатерина Лебедева",
    "rating": 5,
    "deal": "Новостройка в ипотеку",
    "createdAt": "2026-08-11",
    "text": "Ипотеку одобрили в тот же день, документы собрали за нас. Очень выручило, что на просмотрах нас возили сразу по нескольким ЖК."
  },
  {
    "id": "r-seed-4",
    "name": "Михаил Громов",
    "rating": 4,
    "deal": "Купил офис в Москва-Сити",
    "createdAt": "2026-07-18",
    "text": "Хороший сервис и честные цены. Единственное пожелание — хотелось бы получать фото и видео объектов быстрее, но по сути вопросов нет."
  },
  {
    "id": "r-seed-5",
    "name": "Ольга Крылова",
    "rating": 5,
    "deal": "Купила дом в Новой Москве",
    "createdAt": "2026-06-09",
    "text": "Покупали дом для семьи: юристы проверили участок и коммуникации, на сделке сопровождали до регистрации. Рекомендуем друзьям — уже порекомендовали."
  },
  {
    "id": "r-seed-6",
    "name": "Дмитрий Фёдоров",
    "rating": 5,
    "deal": "Продал коммерческое помещение",
    "createdAt": "2026-05-22",
    "text": "Помещение на Тверской продали быстро, нашли покупателя из своей базы. Всё прозрачно: комиссия — как в договоре, без доплат."
  }
];

/* ===== Функции (ПР 12) ===== */

// форматирование цены: 38500000 -> «38 500 000 ₽»
function formatPrice(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'Цена по запросу';
  return new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
}

// скидка в процентах (арифметические операторы)
function calcDiscount(price, oldPrice) {
  if (!oldPrice || oldPrice <= price) return 0;
  return Math.round((1 - price / oldPrice) * 100);
}

// цена за квадратный метр
function pricePerSqm(p) {
  return Math.round(p.price / p.area);
}

// статус объекта (операторы сравнения и логические операторы)
function getStatus(p) {
  const discount = calcDiscount(p.price, p.oldPrice);
  if (discount > 0) return { text: 'Скидка −' + discount + '%', kind: 'sale' };
  if (p.isNew && !p.isHit) return { text: 'Новинка', kind: 'new' };
  if (p.isHit || (p.isNew && p.popular)) return { text: 'Хит', kind: 'hit' };
  return null;
}

// название комнатности
function roomsLabel(p) {
  if (p.category === 'commerce') return 'Коммерческая';
  if (p.category === 'house') return 'Дом, ' + p.rooms + ' комн.';
  return p.rooms === 0 ? 'Студия' : p.rooms + '-комн.';
}

// краткое описание для карточки
function makeShortDescription(p) {
  const floorPart = p.category === 'house' ? p.floors + ' эт.' : p.floor + '/' + p.floors + ' эт.';
  return p.area + ' м², ' + floorPart + ', ' + p.district;
}

/* ===== Демонстрация в консоли (ПР 12) ===== */
function runConsoleDemo() {
  const sample = PROPERTIES[0];
  console.group('Квадрат — проверка JavaScript');
  console.log('Объектов в базе:', PROPERTIES.length);
  console.log('Название (строка):', sample.title);
  console.log('Площадь (число):', sample.area);
  console.log('Новинка (логическое):', sample.isNew);
  console.log('Цена:', formatPrice(sample.price));
  console.log('Скидка:', calcDiscount(sample.price, sample.oldPrice) + '%');
  console.log('Цена за м²:', formatPrice(pricePerSqm(sample)));
  console.log('Статус:', getStatus(sample));
  console.log('Кратко:', makeShortDescription(sample));
  console.log('Дороже 30 млн и больше 60 м²:', sample.price > 30000000 && sample.area > 60);
  console.groupEnd();
}

window.KV_DATA = { CATEGORIES, PROPERTIES, REVIEWS, formatPrice, calcDiscount, pricePerSqm, getStatus, roomsLabel, makeShortDescription, runConsoleDemo };
