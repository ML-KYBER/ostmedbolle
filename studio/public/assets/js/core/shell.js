import { h, icon, byId, clear } from './dom.js';
import { state, subscribe } from './state.js';
import { notify } from './toast.js';
import { confirmSheet } from './confirm-sheet.js';
import { sheetIsOpen } from './sheet.js';

const ROWS = [
  ['hjem', 'pages/home', 'hjem', 'hjem', 'hjem', 'Hjem'],
  ['ny', 'review/review-flow', 'ny-sted', 'ny', 'ny', 'Ny anmeldelse'],
  ['steder', 'places/places', 'steder', 'steder', 'steder', 'Steder'],
  ['sted', 'places/place-editor', 'sted', 'steder', 'steder', 'Sted'],
  ['instagram', 'instagram/instagram-cards', 'instagram', 'steder', 'steder', 'Instagram'],
  ['papirkurv', 'places/trash', 'papirkurv', 'mere', 'papirkurv', 'Papirkurv'],
  ['sikkerhed', 'security/security', 'sikkerhed', 'mere', 'sikkerhed', 'Sikkerhed'],
  ['statistik', 'stats/stats', 'statistik', 'statistik', 'statistik', 'Statistik'],
  ['nyhedsbrev', 'pages/newsletter', 'nyhedsbrev', 'mere', 'nyhedsbrev', 'Nyhedsbrev'],
  ['eksport', 'pages/export', 'eksport', 'mere', 'eksport', 'Eksport'],
  ['mere', 'pages/more', 'mere', 'mere', 'hjaelp', 'Mere'],
];
const SCREENS = new Map(
  ROWS.map(([route, file, name, tab, entry, title]) => [
    route,
    { load: () => import(`../${file}.js`), name, tab, entry, title },
  ]),
);
const ID = /^[\w-]{1,64}$/;
const wide = matchMedia('(min-width: 1200px)');

let started = false;
let token = 0;
let rendering = Promise.resolve();
let shownHash = null;
let mounted = [];

function fits(name, parts, { id, step }) {
  if (name === 'ny') {
    return parts.length === 1 || (parts.length === 3 && ID.test(id) && [1, 2, 3, 4].includes(step));
  }
  if (name === 'sted' || name === 'instagram') return parts.length === 2 && ID.test(id);
  return parts.length === 1;
}

function parse(hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  let parts;
  try {
    parts = path.split('/').map(decodeURIComponent);
  } catch {
    return null;
  }
  const [name, id, step] = parts;
  const screen = SCREENS.get(name || 'hjem');
  const params = { id, step: step === undefined ? undefined : Number(step) };
  params.query = Object.fromEntries(new URLSearchParams(query));
  return screen && fits(name, parts, params) ? { screen, params, key: `${path}?${query}` } : null;
}

function slotsFor(route) {
  const slots = [{ key: route.key, screen: route.screen, params: route.params }];
  if (route.screen === SCREENS.get('sted') && wide.matches) {
    slots.unshift({ key: 'steder?', screen: SCREENS.get('steder'), params: { query: {} } });
  }
  return slots;
}

function errorCard() {
  return h(
    'div.kort',
    h('div.kort-hoved', h('h2', 'Her gik noget galt')),
    h('p.sub', 'Skærmen kunne ikke vises. Prøv igen, eller gå til Hjem.'),
    h(
      'div.knapper',
      h(
        'button.btn.lille.ost',
        { type: 'button', onclick: () => navigate(location.hash) },
        'Prøv igen',
      ),
      h('a.btn.lille.papir', { href: '#hjem' }, 'Til Hjem'),
    ),
  );
}

function dispose(entry) {
  entry.disposed = true;
  try {
    entry.unmount?.();
  } catch {
    entry.unmount = null;
  }
  entry.root.remove();
}

async function run(entry, slot) {
  try {
    const module = await slot.screen.load();
    if (entry.disposed) return;
    const result = await module.mount(entry.root, slot.params);
    if (typeof result !== 'function') return;
    if (entry.disposed) result();
    else entry.unmount = result;
  } catch (error) {
    if (entry.disposed) return;
    console.error(error);
    entry.root.replaceChildren(errorCard());
  }
}

function paintNav(screen) {
  document.body.dataset.fane = screen.tab;
  for (const link of document.querySelectorAll('#app [data-til]')) {
    const side = link.closest('.side') !== null;
    const current = link.dataset.til === (side ? screen.entry : screen.tab);
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function focusHeading(root, mine) {
  const find = () => root.querySelector('h1') ?? root.querySelector('h2');
  const apply = heading => {
    const inside = root.contains(document.activeElement) && document.activeElement !== root;
    if (mine !== token || inside) return;
    heading?.setAttribute('tabindex', '-1');
    (heading ?? byId('indhold')).focus({ preventScroll: true });
  };
  if (find()) return apply(find());
  const watch = new MutationObserver(() => {
    if (!find()) return;
    watch.disconnect();
    clearTimeout(timer);
    apply(find());
  });
  const timer = setTimeout(() => {
    watch.disconnect();
    apply(null);
  }, 800);
  watch.observe(root, { childList: true, subtree: true });
}

function render(force = false, resized = false) {
  const mine = resized ? token : ++token;
  shownHash = location.hash;
  let route = parse(location.hash);
  if (!route) {
    history.replaceState(null, '', '#hjem');
    shownHash = location.hash;
    route = parse('#hjem');
  }
  if (!resized) setActionBar(null);
  const slots = slotsFor(route);
  for (const entry of mounted) {
    if (force || !slots.some(slot => slot.key === entry.key)) dispose(entry);
  }
  mounted = mounted.filter(entry => !entry.disposed);
  const content = byId('indhold');
  const fresh = [];
  const roots = slots.map(slot => {
    const kept = mounted.find(entry => entry.key === slot.key);
    if (kept) return kept.root;
    const root = h('section', { 'data-skaerm': slot.screen.name });
    const entry = { key: slot.key, root, unmount: null, disposed: false };
    mounted.push(entry);
    fresh.push(run(entry, slot));
    return root;
  });
  roots.forEach((root, index) => {
    if (content.children[index] !== root)
      content.insertBefore(root, content.children[index] ?? null);
  });
  paintNav(route.screen);
  const help = route.screen === SCREENS.get('mere') && matchMedia('(min-width: 900px)').matches;
  document.title = `${help ? 'Hjælp' : route.screen.title}, BMO Studio`;
  if (resized) {
    rendering = Promise.all([rendering, ...fresh]);
    return rendering;
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  rendering = Promise.all(fresh).then(() => focusHeading(roots[roots.length - 1], mine));
  return rendering;
}

export function navigate(hash) {
  const target = hash.startsWith('#') ? hash : `#${hash}`;
  if (!started) {
    location.hash = target;
    return Promise.resolve();
  }
  if (location.hash === target) return render(true);
  location.hash = target;
  return render();
}

export { notify, confirmSheet };

export function setActionBar(node) {
  const bar = byId('handling');
  const nodes = [node].flat().filter(Boolean);
  clear(bar).append(...nodes);
  bar.hidden = nodes.length === 0;
  document.body.toggleAttribute('data-handling', nodes.length > 0);
}

function paintMember() {
  const chip = clear(byId('medlem-chip'));
  if (!state.member) return;
  const name = state.member.navn ?? '';
  chip.append(
    h('span.avatar', name.charAt(0).toUpperCase()),
    h('span.tekst', h('span.navn', name), h('a.sub', { href: '#login' }, 'Log ud')),
    h(
      'button',
      {
        type: 'button',
        'data-tema': true,
        'aria-label': 'Skift mellem dag og nat',
        'aria-pressed': document.documentElement.classList.contains('dark'),
      },
      icon('maane'),
    ),
  );
}

function paintStatus() {
  const link = clear(byId('side-status'));
  const checks = state.checks;
  if (!checks) {
    link.append('Se sikkerheden');
    return;
  }
  const green = checks.ok === checks.total;
  link.append(
    h(`span.ok.mini${green ? '' : '.advarsel'}`, icon('tjek')),
    `${checks.ok} af ${checks.total} tjek er grønne`,
  );
}

function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark');
  for (const button of document.querySelectorAll('[data-tema]')) {
    button.setAttribute('aria-pressed', String(dark));
  }
  try {
    localStorage.setItem('studio-tema', dark ? 'dark' : 'light');
  } catch {
    return;
  }
}

async function focusSearch() {
  const find = () => byId('indhold').querySelector('.soeg input, input[type="search"]');
  if (!find()) await navigate('#steder');
  find()?.focus();
}

function watchSideNav() {
  const nav = byId('app').querySelector('.side-nav');
  if (!nav) return;
  const mark = () =>
    nav.toggleAttribute('data-mer', nav.scrollHeight - nav.clientHeight - nav.scrollTop > 1);
  nav.addEventListener('scroll', mark, { passive: true });
  new ResizeObserver(mark).observe(nav);
}

function onKey(event) {
  const typing =
    event.target instanceof Element &&
    event.target.closest('input, textarea, select, [contenteditable]');
  const quiet = event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || typing;
  if (quiet || document.body.dataset.vis !== 'app' || sheetIsOpen()) return;
  if (event.key === 'n' || event.key === 'N') {
    event.preventDefault();
    navigate('#ny');
  } else if (event.key === '/') {
    event.preventDefault();
    focusSearch();
  }
}

function onClick(event) {
  if (event.target instanceof Element && event.target.closest('[data-tema]')) toggleTheme();
}

export function startShell() {
  document.body.dataset.vis = 'app';
  byId('app').hidden = false;
  paintMember();
  paintStatus();
  import('../security/security-checks.js').then(module => module.loadChecks()).catch(() => {});
  if (started) {
    render(true);
    return;
  }
  started = true;
  subscribe(() => {
    paintMember();
    paintStatus();
  });
  addEventListener('hashchange', () => location.hash !== shownHash && render());
  wide.addEventListener('change', () => render(false, true));
  document.addEventListener('keydown', onKey);
  document.addEventListener('click', onClick);
  byId('ny-knap').addEventListener('click', () => navigate('#ny'));
  watchSideNav();
  render();
}
