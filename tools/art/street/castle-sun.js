import { bun } from './bun.js';
import { PARCH, gnomon, parapet, patch, shade, streets, sundial } from './castle-kit.js';
import { piece } from './host.js';
import { CHEESE, CREAM, LEAF, ORANGE, SKY } from './paint.js';
import { box, curve, line, num, oval, ring, seeded, shape, soft, star } from './shapes.js';

export const sunGate = () => {
  const own = seeded(947),
    cx = 586,
    spring = 652,
    inner = 56,
    outer = 76,
    around = (radius, deg, y = spring) => {
      const t = (deg * Math.PI) / 180;
      return [cx + radius * Math.cos(t), y - radius * Math.sin(t)].map(num);
    },
    opening = `M${cx - inner},760L${cx - inner},${spring}A${inner},${inner} 0 0 1 ${cx + inner},${spring}L${cx + inner},760Z`,
    ray = deg => {
      const t = (deg * Math.PI) / 180,
        up = (760 - spring) * Math.sin(t),
        far =
          inner * Math.abs(Math.tan(t)) < 760 - spring
            ? inner / Math.abs(Math.cos(t))
            : up + Math.sqrt(up * up + inner * inner - (760 - spring) ** 2);
      return around(far, deg, 760);
    },
    beams = [0, 2, 4, 6, 8, 10]
      .map(i => {
        const edge = Array.from({ length: 7 }, (_, k) => ray(((i + k / 6) * 180) / 11));
        return `M${cx},760L${edge.join('L')}Z`;
      })
      .join(''),
    arch = Array.from({ length: 9 }, (_, i) =>
      shape(
        `M${around(outer, i * 20)}A${outer},${outer} 0 0 0 ${around(outer, i * 20 + 20)}L${around(inner, i * 20 + 20)}A${inner},${inner} 0 0 1 ${around(inner, i * 20)}Z`,
        i % 2 ? CREAM : CHEESE,
        2.8,
      ),
    ).join(''),
    jambs = [spring, spring + 36, spring + 72]
      .flatMap((y, i) =>
        [cx - outer, cx + inner].map(x =>
          shape(box(x, y, x + outer - inner, y + 36, own, 20, 0.8), i % 2 ? CHEESE : CREAM, 2.8),
        ),
      )
      .join(''),
    sunY = 356,
    rays = star(cx, sunY, 80, 60, 12).map(point => point.map(num).join(',')),
    sunrise =
      piece('sol', shape(`M${rays.join('L')}Z`, ORANGE, 3)) +
      piece(
        'solbolle',
        ring(cx, sunY, 53, CHEESE, 3.2) +
          line(curve(oval(cx, sunY, 43, 43, 24).slice(13, 18), false), 4, '#FFFFFF', {
            opacity: '.55',
          }) +
          bun(own, cx, sunY + 37, 78, 'cool'),
      ),
    facade =
      shape(box(500, 430, 672, 760, own, 40, 1.6), `var(--mur, ${PARCH})`, 3.6) +
      shade(586, 430, 672, 760, own, 0.07) +
      patch(own, 516, 600, 12, 40, LEAF, 0.4) +
      patch(own, 656, 470, 14, 24, SKY, 0.45) +
      streets(own, 506, 448, 666, 560, 0.2) +
      sundial(cx, 486, 34) +
      soft(opening, CREAM) +
      soft(beams, CHEESE) +
      line(opening, 3.6) +
      arch +
      jambs +
      shade(673, 502, 685, 748, own, 0.13);
  return (
    facade +
    sunrise +
    piece('solmur', parapet(own, 498, 674, 394, 418, 440, 4, PARCH) + gnomon(cx, 486, 34))
  );
};
