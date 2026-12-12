import { setupConsent } from '../assets/js/consent.js';
import { setupSiteMenu } from '../assets/js/site-menu.js?v=2';
import { DEFAULTS } from './bake-options.js';
import { normalize, score, verdict } from './bake-rules.js';
import { decodeSeed, encodeSeed, hasSeed } from './bake-seed.js';
import { buildSteps, STEP_TITLES } from './bag-steps.js';
import { loadClosest, renderPlaces, shareResult, showScores } from './bag-result.js';
import { describeBun, modelParams, targetValues } from './bun-view.js';

setupConsent();
setupSiteMenu();

const DISCRETE = ['dough', 'cut', 'butter', 'cheese', 'topping'];

const byId = id => document.getElementById(id);
const page = byId('bag');
const canvas = byId('laerred');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 52rem)');

let choices = hasSeed(location.hash) ? decodeSeed(location.hash) : normalize(DEFAULTS);
let target = targetValues(choices);
const view = { ...target };
let dirty = true;
let renderer = null;
let ownHash = '';
let activeStep = 0;
let model = null;
let svgBun = null;

const steps = buildSteps(byId('trin-liste'), (field, value) => change({ [field]: value }));

const stepNote = document.createElement('p');
stepNote.className = 'laeser-tekst';
stepNote.setAttribute('role', 'status');
page.append(stepNote);

const showStep = (index, announce = false) => {
  activeStep = Math.max(0, Math.min(STEP_TITLES.length - 1, index));
  steps.nodes.forEach((node, i) => node.classList.toggle('aktiv', i === activeStep));
  const last = activeStep === STEP_TITLES.length - 1;
  byId('trin-tilbage').disabled = activeStep === 0;
  byId('trin-naeste').textContent = last ? 'Se dommen' : 'Næste';
  byId('prikker')
    .querySelectorAll('button')
    .forEach((dot, i) => {
      if (i === activeStep) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
  if (announce)
    stepNote.textContent = `${STEP_TITLES[activeStep]}, trin ${activeStep + 1} af ${STEP_TITLES.length}`;
};

byId('trin-liste').addEventListener('focusin', event => {
  event.target.closest('.chip')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
});

const buildDots = () => {
  const holder = byId('prikker');
  STEP_TITLES.forEach((title, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'prik';
    dot.setAttribute('aria-label', title);
    dot.addEventListener('click', () => showStep(index, true));
    holder.append(dot);
  });
};

const approach = (key, dt) => {
  const gap = target[key] - view[key];
  if (Math.abs(gap) < 0.002 || reduced) {
    const moved = view[key] !== target[key];
    view[key] = target[key];
    return moved;
  }
  view[key] += gap * Math.min(1, 7 * dt);
  return true;
};

const frame = dt => {
  let busy = false;
  for (const key of Object.keys(view)) busy = approach(key, dt) || busy;
  if (busy || dirty) {
    model.update(modelParams(choices, view));
    dirty = false;
  }
  return model.settle(dt) || busy;
};

const draw = () => {
  if (renderer) renderer.request();
  else svgBun.update(modelParams(choices, target));
};

const updateHash = () => {
  ownHash = `#${encodeSeed(choices)}`;
  history.replaceState(null, '', ownHash);
};

const refresh = () => {
  const scores = score(choices);
  showScores(byId('scorer'), scores);
  byId('dom').textContent = verdict(choices);
  steps.show(choices);
  canvas.setAttribute('aria-label', describeBun(choices));
  page.dataset.total = String(scores.total);
  if (!byId('ligner').hidden) showClosest();
};

const change = patch => {
  const before = choices;
  choices = normalize({ ...choices, ...patch });
  target = targetValues(choices);
  if (DISCRETE.some(key => before[key] !== choices[key])) model?.bump();
  dirty = true;
  refresh();
  updateHash();
  draw();
};

const showClosest = async () => {
  const places = await loadClosest(score(choices));
  renderPlaces(byId('ligner-liste'), places);
};

const compareButton = byId('sammenlign');
compareButton.addEventListener('click', async () => {
  const box = byId('ligner');
  const opening = box.hidden;
  box.hidden = !opening;
  compareButton.setAttribute('aria-expanded', String(opening));
  if (opening) await showClosest();
});

byId('del').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}${ownHash}`;
  byId('besked').textContent = await shareResult(score(choices), url);
});

byId('bag-igen').addEventListener('click', () => {
  byId('besked').textContent = '';
  change(DEFAULTS);
  showStep(0);
  renderer?.wake();
});

byId('trin-tilbage').addEventListener('click', () => showStep(activeStep - 1, true));
byId('trin-naeste').addEventListener('click', () => {
  if (activeStep === STEP_TITLES.length - 1) byId('resultat').scrollIntoView({ block: 'start' });
  else showStep(activeStep + 1, true);
});

addEventListener('hashchange', () => {
  if (location.hash === ownHash || !hasSeed(location.hash)) return;
  choices = decodeSeed(location.hash);
  target = targetValues(choices);
  ownHash = location.hash;
  dirty = true;
  refresh();
  draw();
});

const setLoop = state => {
  page.dataset.loop = state;
};

const startWebGL = async () => {
  const { hasWebGL, createStage } = await import('./bun-stage.js');
  if (!hasWebGL()) return false;
  const { createBunModel } = await import('./bun-model.js');
  model = createBunModel();
  const stage = createStage({ canvas, frame, reduced, onLoop: setLoop });
  stage.scene.add(model.root);
  renderer = stage;
  return true;
};

const startFallback = async () => {
  const { createSvgBun } = await import('./bun-svg.js');
  canvas.hidden = true;
  const host = byId('svg-vaerten');
  host.hidden = false;
  svgBun = createSvgBun(host);
  byId('scene-tip').textContent = 'Din browser kan ikke tegne i 3D, så bollen er en tegning.';
};

buildDots();
showStep(0);
refresh();
const webgl = await startWebGL().catch(() => false);
if (!webgl) await startFallback();
page.dataset.lage = webgl ? 'webgl' : 'svg';
if (hasSeed(location.hash)) updateHash();
draw();
