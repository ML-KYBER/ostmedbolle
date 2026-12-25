import { pickRandom, randomBetween } from '../core/utils.js';

const SVG = 'http://www.w3.org/2000/svg';
const BUNS = [1, 2, 3, 4, 5, 6];

export function setupParticles({ layer, frame, calm, sprite }) {
  const pieces = new Set();

  const cheeseSlice = size => {
    const svg = document.createElementNS(SVG, 'svg');
    const use = document.createElementNS(SVG, 'use');
    svg.setAttribute('viewBox', '0 0 48 48');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    use.setAttribute('href', `${sprite}#ostskive`);
    svg.append(use);
    return svg;
  };
  const bun = size => {
    const img = document.createElement('img');
    img.src = `assets/bun-${pickRandom(BUNS)}.svg`;
    img.alt = '';
    img.width = size;
    img.height = size;
    return img;
  };

  const step = dt => {
    for (const piece of pieces) {
      piece.age += dt;
      if (piece.age >= piece.life) {
        piece.el.remove();
        pieces.delete(piece);
        continue;
      }
      piece.vy += piece.gravity * dt;
      piece.vx *= 1 - piece.drag * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.turn += piece.spin * dt;
      const t = piece.age / piece.life;
      const scale = piece.grow ? 0.5 + t * piece.grow : 1 - t * 0.3;
      const fade = t < piece.hold ? 1 : 1 - (t - piece.hold) / (1 - piece.hold);
      piece.el.style.translate = `${piece.x.toFixed(1)}px ${piece.y.toFixed(1)}px`;
      piece.el.style.rotate = `${piece.turn.toFixed(0)}deg`;
      piece.el.style.scale = scale.toFixed(2);
      piece.el.style.opacity = fade.toFixed(2);
    }
    return pieces.size > 0;
  };

  const add = (el, x, y, options) => {
    const origin = layer.getBoundingClientRect();
    const piece = {
      el,
      x: x - origin.left,
      y: y - origin.top,
      vx: 0,
      vy: 0,
      gravity: 900,
      drag: 0,
      spin: 0,
      turn: randomBetween(-20, 20),
      life: 0.6,
      hold: 0.4,
      grow: 0,
      age: 0,
      ...options,
    };
    el.style.translate = `${piece.x}px ${piece.y}px`;
    layer.append(el);
    pieces.add(piece);
    frame.add(step);
  };

  const dot = className => {
    const el = document.createElement('i');
    el.className = className;
    return el;
  };

  return {
    puff(x, y) {
      if (calm.matches) return;
      for (const side of [-1, 1])
        for (let n = 0; n < 2; n++)
          add(dot('krymmel puf'), x + side * randomBetween(4, 10), y - randomBetween(2, 6), {
            vx: side * randomBetween(40, 110),
            vy: randomBetween(-30, -8),
            gravity: -20,
            drag: 3,
            life: 0.42,
            hold: 0.15,
            grow: 1.5,
          });
    },
    crumbs(x, y, count = 7) {
      if (calm.matches) return;
      for (let n = 0; n < count; n++) {
        const angle = randomBetween(0, Math.PI * 2);
        const speed = randomBetween(90, 230);
        add(dot('krymmel krumme'), x, y, {
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 80,
          spin: randomBetween(-500, 500),
          life: randomBetween(0.45, 0.7),
          hold: 0.5,
        });
      }
    },
    burst(x, y) {
      if (calm.matches) return;
      for (let n = 0; n < 22; n++) {
        const el = document.createElement('i');
        el.className = 'krymmel fest';
        el.append(n % 3 === 0 ? cheeseSlice(26) : bun(24 + ((Math.random() * 12) | 0)));
        const angle = randomBetween(Math.PI * 0.15, Math.PI * 0.85);
        const speed = randomBetween(140, 420);
        add(el, x, y, {
          vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? -1 : 1),
          vy: Math.sin(angle) * speed * -0.25 + randomBetween(-60, 60),
          gravity: randomBetween(380, 620),
          drag: 0.6,
          spin: randomBetween(-260, 260),
          life: randomBetween(1.5, 2.1),
          hold: 0.7,
        });
      }
    },
  };
}
