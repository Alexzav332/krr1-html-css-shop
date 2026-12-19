// Точка входа. Страницы остаются обычным HTML (поиск, доступность, работа без JS),
// а динамические блоки — React-компоненты, которые монтируются в элементы с data-react="…".
import { createRoot } from 'react-dom/client';
import { HeaderActions, Toasts, ToTop, Effects, Chat, CountUp } from './ui.jsx';
import { RequestForm, RequestDialog } from './forms.jsx';
import { Popular, StatusLine, Recent, Catalog, CatCount, ProductPage } from './pages.jsx';
import { AccountPage } from './account.jsx';
import { ReviewsPage, RatingSummary } from './reviews.jsx';
import { ComparePage, CompareBar } from './compare.jsx';
import { MatchQuiz } from './quiz.jsx';
import { Valuation } from './valuation.jsx';
import { DistrictMap } from './map.jsx';
import { OfficeMap } from './officeMap.jsx';
import { AdminPage } from './admin.jsx';
import './store.js';

const registry = {
  'header-actions': () => <HeaderActions />,
  'count-up': d => <CountUp count={d.count} suffix={d.suffix} />,
  popular: () => <Popular />,
  'status-line': () => <StatusLine />,
  recent: () => <Recent />,
  'rating-summary': () => <RatingSummary />,
  catalog: () => <Catalog />,
  'cat-count': d => <CatCount catCount={d.catCount} />,
  product: () => <ProductPage />,
  account: () => <AccountPage />,
  reviews: () => <ReviewsPage />,
  compare: () => <ComparePage />,
  match: () => <MatchQuiz />,
  valuation: () => <Valuation />,
  'district-map': () => <DistrictMap />,
  'office-map': () => <OfficeMap />,
  admin: () => <AdminPage />,
  'request-form': d => <RequestForm prefix={d.prefix} topic={d.topic} />
};

function start() {
  document.querySelectorAll('[data-react]').forEach(el => {
    const view = registry[el.dataset.react];
    if (view) createRoot(el).render(view({ ...el.dataset }));
  });
  // элементы, общие для всех страниц: чат, уведомления, «наверх», окно заявки
  const host = document.createElement('div');
  host.id = 'kv-react-root';
  document.body.append(host);
  createRoot(host).render(<><Chat /><CompareBar /><Toasts /><ToTop /><RequestDialog /><Effects /></>);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
