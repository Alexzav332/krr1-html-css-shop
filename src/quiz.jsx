// 12. Подбор по анкете: 4 вопроса, затем топ-3 объекта с процентом совпадения
import { useMemo, useState } from 'react';
import * as D from './data.js';
import { PropertyCard } from './cards.jsx';
import { useProperties, openRequestDialog } from './store.js';

const STEPS = [
  { id: 'goal', q: 'Для чего вам недвижимость?', opts: [['live', 'Для жизни в городе'], ['invest', 'Как инвестиция'], ['country', 'Для жизни за городом'], ['business', 'Для бизнеса']] },
  { id: 'budget', q: 'Какой у вас бюджет?', opts: [['15', 'До 15 млн ₽'], ['30', '15–30 млн ₽'], ['60', '30–60 млн ₽'], ['999', 'Больше 60 млн ₽']] },
  { id: 'rooms', q: 'Сколько комнат нужно?', opts: [['any', 'Не важно'], ['0', 'Студия'], ['1', '1 комната'], ['2', '2 комнаты'], ['3', '3 и больше']] },
  { id: 'prio', q: 'Что важнее всего?', opts: [['center', 'Центр города'], ['fresh', 'Новый дом'], ['space', 'Много места'], ['price', 'Низкая цена за метр']] }
];
const GOAL_CATS = { live: ['flat', 'new'], invest: ['flat', 'new', 'commerce'], country: ['house'], business: ['commerce'] };
const BUDGET = { 15: [0, 15e6], 30: [15e6, 30e6], 60: [30e6, 60e6], 999: [60e6, Infinity] };
const CENTER = ['Пресненский', 'Арбат', 'Хамовники', 'Тверской'];
const sqm = p => p.pricePerSqm || D.pricePerSqm(p);

// возвращает { score: 0..100, reasons: [...] }. Баллы: тип 35, бюджет 30, комнаты 15, приоритет 20
export function scoreProperty(p, a, ranks) {
  let score = 0; const reasons = [];
  if (GOAL_CATS[a.goal].includes(p.category)) { score += 35; reasons.push('подходит по типу'); }
  const [lo, hi] = BUDGET[a.budget];
  if (p.price >= lo && p.price <= hi) { score += 30; reasons.push('в вашем бюджете'); }
  else if (p.price < lo) { score += 22; reasons.push('дешевле бюджета'); }
  else if (p.price <= hi * 1.15) { score += 12; reasons.push('чуть выше бюджета'); }
  if (p.category === 'commerce' || p.category === 'house') score += 10;
  else if (a.rooms === 'any') score += 15;
  else {
    const want = Number(a.rooms), diff = Math.abs((a.rooms === '3' ? Math.min(p.rooms, 3) : p.rooms) - want);
    if (diff === 0) { score += 15; reasons.push('нужное число комнат'); } else if (diff === 1) score += 8;
  }
  if (a.prio === 'center') { if (CENTER.includes(p.district)) { score += 20; reasons.push('в центре'); } else score += 5; }
  if (a.prio === 'fresh') { if (p.isNew || p.year >= 2020) { score += 20; reasons.push('новый дом'); } else if (p.year >= 2010) score += 10; }
  if (a.prio === 'space') { score += p.area >= 100 ? 20 : p.area >= 70 ? 15 : p.area >= 50 ? 10 : 5; if (p.area >= 70) reasons.push('просторный'); }
  if (a.prio === 'price') { const r = ranks.get(p.id); score += Math.round(20 * (1 - r)); if (r < .35) reasons.push('низкая цена за м²'); }
  return { score: Math.min(100, score), reasons };
}

export function MatchQuiz() {
  const all = useProperties();
  const [step, setStep] = useState(0);
  const [a, setA] = useState({});
  const done = step >= STEPS.length;

  const top = useMemo(() => {
    if (!done) return [];
    const sorted = all.slice().sort((x, y) => sqm(x) - sqm(y)), ranks = new Map();
    sorted.forEach((p, i) => ranks.set(p.id, sorted.length > 1 ? i / (sorted.length - 1) : 0));
    return all.map(p => ({ p, ...scoreProperty(p, a, ranks) })).sort((x, y) => y.score - x.score).slice(0, 3);
  }, [done, all, a]);

  const pick = (id, val) => { setA(s => ({ ...s, [id]: val })); setStep(s => s + 1); };
  const reset = () => { setA({}); setStep(0); };

  if (!done) {
    const s = STEPS[step];
    return (
      <section className="panel quiz" aria-labelledby="quiz-q">
        <div className="quiz-progress" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={step} aria-label="Прогресс анкеты">
          <i style={{ width: (step / STEPS.length * 100) + '%' }} />
        </div>
        <p className="muted">{`Вопрос ${step + 1} из ${STEPS.length}`}</p>
        <h2 id="quiz-q">{s.q}</h2>
        <div className="quiz-opts">
          {s.opts.map(([val, label]) => <button key={val} type="button" className="quiz-opt" aria-pressed={a[s.id] === val} onClick={() => pick(s.id, val)}>{label}</button>)}
        </div>
        {step > 0 && <div className="btn-row"><button className="btn btn-outline btn-sm" type="button" onClick={() => setStep(step - 1)}>← Назад</button></div>}
      </section>
    );
  }
  return (
    <section aria-labelledby="quiz-res">
      <h2 id="quiz-res">Вам подойдут</h2>
      <p className="muted">Процент показывает, насколько объект совпадает с вашими ответами.</p>
      <div className="grid">
        {top.map(({ p, score, reasons }) => (
          <div className="match-item" key={p.id}>
            <p className="match-score"><span className="match-pct">{score}%</span> совпадение</p>
            {reasons.length > 0 && <ul className="chips">{reasons.map(r => <li key={r}>{r}</li>)}</ul>}
            <PropertyCard p={p} />
          </div>
        ))}
      </div>
      <div className="btn-row">
        <button className="btn" type="button" onClick={() => openRequestDialog({ topic: 'Покупка' })}>Обсудить подборку с менеджером</button>
        <button className="btn btn-outline" type="button" onClick={reset}>Пройти заново</button>
      </div>
    </section>
  );
}
