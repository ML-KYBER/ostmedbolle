import { wayFrom } from './level.js';

const NEARER = 30;

export const createGuide = ({ easy, particles, dom, lines }, hero) => {
  const soon = 12 - Math.min(3, easy) * 3;
  let best = Infinity;
  let lost = 0;
  let calls = 0;
  let crumb = 0;

  const dropCrumb = ([nextX, nextY]) => {
    const dx = nextX - hero.x;
    const dy = nextY - hero.y;
    const far = Math.max(1, Math.hypot(dx, dy));
    const aside = (Math.random() - 0.5) * 80;
    particles.add({
      kind: 'crumb',
      x: hero.x - (dy / far) * aside,
      y: hero.y + (dx / far) * aside,
      over: true,
      vx: (dx / far) * 190,
      vy: (dy / far) * 190,
      size: 5 + Math.random() * 5,
      life: 1.3,
      spin: 5,
      color: '#ffd27a',
    });
  };

  return {
    get lost() {
      return lost;
    },
    step(dt) {
      const way = wayFrom(hero.x, hero.y);
      if (way.left < best - NEARER) {
        best = way.left;
        lost = lost > soon ? soon - 3 : 0;
        calls = 0;
      } else lost += dt;
      if (hero.x > 60 && lost > soon) {
        crumb += dt * 11;
        while (crumb > 1) {
          crumb--;
          dropCrumb(way.next);
        }
      }
      if (lost <= 25 * (calls + 1)) return;
      calls++;
      dom.say(lines.navn, calls % 2 ? lines.krummer : lines.kalder, 4200);
    },
  };
};
