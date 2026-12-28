import { setupConsent } from '../assets/js/privacy/consent.js';
import { setupSiteMenu } from '../assets/js/pages/site-menu.js';
import { ABROAD, areaOf } from '../assets/js/places/geography.js';
import { pricedVisits } from './visits.js';
import { describe, pointModels } from './facts.js';
import {
  afterFirstPaint,
  bootstrapJobs,
  groupResults,
  inTurns,
  runInSlices,
} from './background.js';
import { renderHero } from './hero.js';
import { setupCheck } from './check-bun.js';
import { redrawIndexChart, renderIndexSection } from './index-section.js';
import { renderTable } from './index-table.js';
import { renderIngredients } from './ingredients.js';
import { drawAreas, renderAreas } from './areas.js';
import { renderBands } from './bands.js';
import { renderMethod } from './method.js';
import { setupPageTransitions } from './transitions.js';

setupConsent({ page: 'indeks' });
setupSiteMenu();
setupPageTransitions();
document.documentElement.classList.add('js');

const { steder } = await import('../assets/js/places/place-data.js');
const visits = pricedVisits(steder);
const facts = describe(visits, steder, place => areaOf(place) !== ABROAD);
const drawCheck = setupCheck(visits);

const renderModels = models => [
  () => renderIngredients(facts, models),
  () => renderIndexSection(facts, models),
  redrawIndexChart,
  () => renderAreas(facts, models),
  () => renderTable(facts, models),
  () => renderMethod(facts, models),
];

const withIntervals = results => inTurns(renderModels(groupResults(results)));

renderHero(facts);
inTurns([
  drawCheck,
  () => renderBands(facts),
  () => drawAreas(facts),
  () => {
    const models = pointModels(visits);
    inTurns([
      ...renderModels(models),
      () => afterFirstPaint(() => runInSlices(bootstrapJobs(visits), withIntervals)),
    ]);
  },
]);

const redraw = () => {
  drawCheck();
  redrawIndexChart();
  drawAreas(facts);
};

let frame = 0;
let width = innerWidth;
new ResizeObserver(() => {
  if (Math.abs(innerWidth - width) < 2) return;
  width = innerWidth;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(redraw);
}).observe(document.querySelector('main'));

const observer = new IntersectionObserver(
  entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('vist');
      observer.unobserve(entry.target);
    }
  },
  { threshold: 0.05 },
);
document.querySelectorAll('.blok').forEach(card => observer.observe(card));
