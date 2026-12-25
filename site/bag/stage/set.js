import { CLOCK, DIAL, PAGES, PEOPLE } from './set-plan.js';

const SVG = 'http://www.w3.org/2000/svg';
const PAGE = PAGES.room;
const SUN_BEAM = 'M198,430L412,376L720,800L350,800Z';
const SUN_CORE = 'M236,426L366,392L560,800L420,800Z';
const SPRITE = `${new URL('../bageri.svg', import.meta.url).pathname}?v=2`;

const SKY = [
  [0, '#1B2446'],
  [0.4, '#3A3470'],
  [0.7, '#8F6BBF'],
  [1, '#7CC8F2'],
];
const HORIZON = [
  [0, '#2A3765'],
  [0.4, '#8F6BBF'],
  [0.7, '#FF9AC8'],
  [1, '#FFC9A3'],
];
const ROOFS = [
  [0, '#2B2340'],
  [1, '#5A4B73'],
];
const LANTERN = [
  [0, '#FFD84A'],
  [0.7, '#FFD84A'],
  [1, '#FFF3D6'],
];

const clamp01 = value => Math.min(1, Math.max(0, value));
const smooth = value => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const ramp = (stops, t) => {
  let i = stops.findIndex(([at]) => t <= at);
  if (i <= 0) i = 1;
  const [fromAt, from] = stops[i - 1],
    [toAt, to] = stops[i],
    share = clamp01((t - fromAt) / (toAt - fromAt)),
    a = channels(from),
    b = channels(to);
  return `#${a
    .map((value, k) =>
      Math.round(value + (b[k] - value) * share)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

const node = (name, attributes = {}) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};
const use = (id, attributes = {}) => node('use', { href: `${SPRITE}#${id}`, ...attributes });

export const placeFigure = (group, spot, origin) =>
  group.setAttribute(
    'transform',
    `translate(${spot.x - origin.x * spot.scale} ${spot.y - origin.y * spot.scale}) scale(${spot.scale})`,
  );

export const APPRENTICE_ORIGIN = { x: 70, y: 156 };
export const BAKER_ORIGIN = { x: 60, y: 118 };

export const createSet = root => {
  const layer = name =>
    node('svg', { class: name, 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid slice' });
  const back = layer('bageri-bag'),
    front = layer('bageri-for'),
    hour = use('ur-time'),
    minute = use('ur-minut'),
    pointer = use('ovn-viser'),
    baker = node('g', { class: 'bager figur' }),
    apprentice = node('g', { class: 'laerling figur' });
  const sunDefs = node('defs'),
    sunGradient = node('linearGradient', { id: 'bageri-sol', x1: 0, y1: 0, x2: 0, y2: 1 });
  sunGradient.append(
    node('stop', { offset: 0, 'stop-color': '#FFF6C8', 'stop-opacity': 0.95 }),
    node('stop', { offset: 1, 'stop-color': '#FFD27A', 'stop-opacity': 0.3 }),
  );
  sunDefs.append(sunGradient);
  const warm = node('rect', {
      x: PAGE.x,
      y: PAGE.y,
      width: PAGE.width,
      height: PAGE.height,
      fill: '#FFB35C',
      opacity: 0,
    }),
    beam = node('path', { d: SUN_BEAM, fill: 'url(#bageri-sol)', opacity: 0 }),
    beamCore = node('path', { d: SUN_CORE, fill: '#FFF6C8', opacity: 0 });
  back.append(
    use('rum-bag'),
    hour,
    minute,
    pointer,
    baker,
    use('rum-midt'),
    apprentice,
    use('braet'),
  );
  front.append(use('rum-for'), sunDefs, warm, beam, beamCore);
  root.append(back, front);
  const values = new Map();
  const put = (name, value) => {
    values.set(name, String(value));
    root.style.setProperty(`--${name}`, value);
  };
  let sprite = null;

  const dawn = amount => {
    const t = clamp01(amount);
    dawn.level = t;
    const morning = smooth(t / 0.46);
    beam.setAttribute('opacity', (0.6 * morning).toFixed(3));
    beamCore.setAttribute('opacity', (0.22 * morning).toFixed(3));
    warm.setAttribute('opacity', (0.12 * smooth((t - 0.1) / 0.6)).toFixed(3));
    put('himmel', ramp(SKY, t));
    put('himmel-lav', ramp(HORIZON, t));
    put('tage', ramp(ROOFS, t));
    put('lygte', ramp(LANTERN, t));
    put('stjerner', (1 - smooth(t / 0.6)).toFixed(3));
    put('gadelys', (1 - smooth((t - 0.5) / 0.4)).toFixed(3));
    put('sol', smooth((t - 0.45) / 0.5).toFixed(3));
    put('nat', (0.16 - 0.15 * smooth(t)).toFixed(3));
    put('kegle', (0.18 - 0.1 * smooth(t)).toFixed(3));
    hour.setAttribute('transform', `translate(${CLOCK.x} ${CLOCK.y}) rotate(${(5 + 2 * t) * 30})`);
    minute.setAttribute('transform', `translate(${CLOCK.x} ${CLOCK.y}) rotate(${(t * 720) % 360})`);
  };
  const heat = amount => {
    const t = clamp01(amount);
    put('varme', t.toFixed(3));
    pointer.setAttribute('transform', `translate(${DIAL.x} ${DIAL.y}) rotate(${-120 + 240 * t})`);
  };
  dawn(0);
  heat(0);

  const frame = ({ x, y, width, height }) => {
    const box = `${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)}`;
    back.setAttribute('viewBox', box);
    front.setAttribute('viewBox', box);
  };

  const standalone = (layerNode, defs, box, width, height) => {
    const copy = layerNode.cloneNode(true);
    const worker = copy.querySelector('.laerling');
    if (worker) {
      placeFigure(worker, PEOPLE.apprenticeHold, APPRENTICE_ORIGIN);
      const hat = worker.querySelector('.hat');
      worker.replaceChildren(use('laerling-ben'), use('laerling-hold'), ...(hat ? [hat] : []));
    }
    copy.setAttribute('viewBox', `${box.x} ${box.y} ${box.width} ${box.height}`);
    copy.setAttribute('width', width);
    copy.setAttribute('height', height);
    const text = new XMLSerializer()
      .serializeToString(copy)
      .replace(/href="[^"#]*#/g, 'href="#')
      .replace(/>/, `>${defs}`);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  };

  const load = source =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('set image'));
      image.src = source;
    });

  const raster = async (box, width, height) => {
    sprite ??= await fetch(SPRITE).then(response => response.text());
    const defs = sprite
      .slice(sprite.indexOf('<defs>'), sprite.indexOf('</defs>') + 7)
      .replace(
        /var\(--([a-z-]+),\s*([^)]+)\)/g,
        (_, name, fallback) => values.get(name) ?? fallback,
      );
    return Promise.all([
      load(standalone(back, defs, box, width, height)),
      load(standalone(front, defs, box, width, height)),
    ]);
  };

  return {
    back,
    front,
    baker,
    apprentice,
    use,
    frame,
    dawn,
    heat,
    pan: amount => put('pande', clamp01(amount).toFixed(3)),
    raster,
    dispose: () => {
      back.remove();
      front.remove();
    },
  };
};
