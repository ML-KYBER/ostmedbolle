import { trustedHTML } from '../core/trusted-types.js';
import { footer, hero, query, soundButton } from '../core/dom.js';

const parseSvg = markup => {
  const template = document.createElement('template');
  template.innerHTML = trustedHTML(markup);
  return template.content.firstChild;
};

const CLOUD_PATH =
  'M36 100A25 25 0 0 1 34 52A32 32 0 0 1 90 30A36 36 0 0 1 156 46A29 29 0 0 1 172 100Z';

const CLOUD_SVG = parseSvg(
  `<svg viewBox="6 10 188 98" aria-hidden="true"><path class="s" transform="translate(4 4)" d="${CLOUD_PATH}"/><path d="${CLOUD_PATH}"/></svg>`,
);

const PLANE_SVG = parseSvg(
  '<svg class="fly" viewBox="0 0 130 64" aria-hidden="true"><path class="o" d="M12 30 6 8h14l14 20Z"/><path d="M10 34c0-7 8-10 20-10h62c12 0 22 5 24 11-2 6-12 10-24 10H30c-12 0-20-4-20-11z"/><circle class="c" cx="52" cy="32" r="3.5"/><circle class="c" cx="66" cy="32" r="3.5"/><circle class="c" cx="80" cy="32" r="3.5"/><path class="o" d="M14 36h16l-6 8h-8z"/><path class="o" d="M56 38h26l-10 20H60z"/><path class="k prop" d="M118 19c3 5 3 27 0 32-3-5-3-27 0-32z"/><circle class="k" cx="118" cy="35" r="3"/></svg>',
);

export const createFilm = light => {
  const film = document.createElement('div');
  film.className = light ? 'dyk let' : 'dyk';
  document.body.append(film);
  return film;
};

export const flyPlane = (film, forward, light = false) => {
  const plane = PLANE_SVG.cloneNode(true),
    w = innerWidth,
    h = innerHeight,
    direction = forward ? 1 : -1,
    startX = forward ? -200 : w + 200,
    endX = forward ? w + 200 : -200;
  const planeFrame = (x, y, angle) => ({
    transform: `translate(${Math.round(x)}px,${Math.round(y)}px) rotate(${angle * direction}deg) scaleX(${direction})`,
  });
  film.append(plane);
  plane.animate(
    [
      planeFrame(startX, h * 0.42, -6),
      { ...planeFrame((startX + endX) / 2, h * 0.3, -2), offset: 0.5 },
      planeFrame(endX, h * 0.2, -7),
    ],
    { duration: light ? 1600 : 2300, easing: 'cubic-bezier(.35,.15,.65,.85)', fill: 'both' },
  );
};

const puffCloud = (film, [x, y], forward, light, delay = 0) => {
  const cloud = CLOUD_SVG.cloneNode(true),
    diagonal = Math.hypot(innerWidth, innerHeight),
    angle = Math.random() * Math.PI * 2,
    flip = Math.random() < 0.5 ? -1 : 1,
    endScale = light ? 1.8 + Math.random() * 1.2 : 2.6 + Math.random() * 2;
  const placeAt = (distance, scale) =>
    `translate(${Math.round(x + Math.cos(angle) * distance)}px,${Math.round(y + Math.sin(angle) * distance * 0.8)}px) translate(-50%,-50%) scale(${flip * scale},${scale})`;
  film.prepend(cloud);
  cloud.style.opacity = '0';
  const animation = cloud.animate(
      [
        { transform: placeAt(diagonal * (0.03 + Math.random() * 0.12), 0.3), opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: placeAt(diagonal * (0.75 + Math.random() * 0.4), endScale), opacity: 1 },
      ],
      {
        duration: light ? 800 + Math.random() * 250 : 950 + Math.random() * 350,
        delay,
        easing: 'cubic-bezier(.55,0,.85,.55)',
        direction: forward ? 'normal' : 'reverse',
        fill: forward ? 'both' : 'forwards',
      },
    );
  animation.finished.then(
    () => cloud.remove(),
    () => cloud.remove(),
  );
  return animation;
};

export const startClouds = (film, point, forward, light = false) => {
  if (light) {
    const planned = Array.from({ length: 14 }, (_, i) => puffCloud(film, point, forward, true, i * 110));
    return () => {
      for (const animation of planned)
        if ((animation.currentTime ?? 0) < animation.effect.getTiming().delay) animation.cancel();
    };
  }
  let count = 0,
    timer = 0;
  const tick = () => {
    puffCloud(film, point, forward, light);
    if (count < 8 && !light) puffCloud(film, point, forward, light);
    count++;
    timer = setTimeout(tick, light ? (count < 6 ? 90 : 200) : count < 10 ? 70 : 160);
  };
  tick();
  return () => clearTimeout(timer);
};

export const pushTargets = () =>
  [query('.rain'), hero.main, query('.univers'), footer, soundButton].filter(Boolean);

export const pushPage = ([x, y], forward, light = false) =>
  pushTargets().map(element => {
    const rect = element.getBoundingClientRect();
    element.style.transformOrigin = `${Math.round(x - rect.left)}px ${Math.round(y - rect.top)}px`;
    return element.animate(
      light
        ? [
            { scale: '1', opacity: 1 },
            { scale: '4', opacity: 0 },
          ]
        : [
            { scale: '1', filter: 'blur(0)', opacity: 1 },
            { scale: '7', filter: 'blur(10px)', opacity: 0 },
          ],
      {
        duration: light ? 750 : 1000,
        easing: 'cubic-bezier(.6,0,.9,.5)',
        direction: forward ? 'normal' : 'reverse',
        fill: 'forwards',
      },
    );
  });

export const clearPush = animations => {
  for (const animation of animations) {
    animation.cancel();
    animation.effect.target.style.transformOrigin = '';
  }
};
