'use strict';

module.exports = kit => {
  const { INK, CREAM, CHEESE, ORANGE, CRUST, num, wobble, curve, soft, line } = kit;

  const GLASS = 'var(--glas, #DDEFF8)';
  const SILL = 'var(--karm, #F3E2C6)';
  const RIND = '#E89A1E';
  const BUN = '#F0AE55';

  const rect = (x1, y1, x2, y2) => `M${num(x1)},${num(y1)}H${num(x2)}V${num(y2)}H${num(x1)}Z`;

  const arch = (x, y, w, h) => {
    const r = w / 2;
    return `M${num(x)},${num(y + h)}V${num(y + r)}A${num(r)},${num(r)} 0 0 1 ${num(x + w)},${num(y + r)}V${num(y + h)}Z`;
  };

  const disc = (cx, cy, r) =>
    `M${num(cx - r)},${num(cy)}a${num(r)},${num(r)} 0 1 0 ${num(r * 2)},0a${num(r)},${num(r)} 0 1 0 ${num(-r * 2)},0Z`;

  const tint = (d, tone, opacity) => soft(d, tone, { opacity: String(opacity) });

  const marks = (d, tone, opacity, width = 2.2) =>
    line(d, width, tone, { opacity: String(opacity) });

  const inked = (content, transform = '') =>
    `<g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round"${transform ? ` transform="${transform}"` : ''}>${content}</g>`;

  const bit = (d, fill, width) => `<path d="${d}" fill="${fill}" stroke-width="${width}"/>`;

  const vault = (x1, x2, spring, rise, random, count = 16, amount = 1.2) => {
    const mid = (x1 + x2) / 2,
      half = (x2 - x1) / 2;
    return wobble(
      Array.from({ length: count + 1 }, (_, i) => {
        const t = Math.PI - (Math.PI * i) / count;
        return [mid + half * Math.cos(t), spring - rise * Math.sin(t)];
      }),
      random,
      amount,
    );
  };

  const vaultPath = (x1, x2, spring, rise, random, count, amount) =>
    curve([
      ...vault(x1, x2, spring, rise, random, count, amount),
      [x2, spring + 8],
      [x1, spring + 8],
    ]);

  const snow = (x1, x2, y) =>
    `<path d="M${num(x1)},${num(y + 4)}Q${num(x1 - 3)},${num(y - 5)} ${num(x1 + 9)},${num(y - 4)}L${num(x2 - 9)},${num(y - 5)}Q${num(x2 + 3)},${num(y - 4)} ${num(x2)},${num(y + 4)}Q${num((x1 + x2) / 2)},${num(y + 7)} ${num(x1)},${num(y + 4)}Z" fill="var(--sne, transparent)" stroke="var(--sne-kant, transparent)" stroke-width="3" stroke-linejoin="round"/>`;

  const suitPath = (kind, cx, cy, s) => {
    const stem = `M${num(cx)},${num(cy + s * 0.1)}L${num(cx + s * 0.42)},${num(cy + s)}H${num(cx - s * 0.42)}Z`;
    if (kind === 'hjerter')
      return `M${num(cx)},${num(cy + s)}C${num(cx - s * 1.7)},${num(cy - s * 0.2)} ${num(cx - s * 0.7)},${num(cy - s * 1.4)} ${num(cx)},${num(cy - s * 0.45)}C${num(cx + s * 0.7)},${num(cy - s * 1.4)} ${num(cx + s * 1.7)},${num(cy - s * 0.2)} ${num(cx)},${num(cy + s)}Z`;
    if (kind === 'ruder')
      return `M${num(cx)},${num(cy - s)}L${num(cx + s * 0.78)},${num(cy)}L${num(cx)},${num(cy + s)}L${num(cx - s * 0.78)},${num(cy)}Z`;
    if (kind === 'spar')
      return `M${num(cx)},${num(cy - s)}C${num(cx + s * 1.7)},${num(cy + s * 0.1)} ${num(cx + s * 0.7)},${num(cy + s * 1.2)} ${num(cx)},${num(cy + s * 0.35)}C${num(cx - s * 0.7)},${num(cy + s * 1.2)} ${num(cx - s * 1.7)},${num(cy + s * 0.1)} ${num(cx)},${num(cy - s)}Z${stem}`;
    return (
      disc(cx, cy - s * 0.5, s * 0.46) +
      disc(cx - s * 0.5, cy + s * 0.2, s * 0.46) +
      disc(cx + s * 0.5, cy + s * 0.2, s * 0.46) +
      stem
    );
  };

  const suit = (kind, cx, cy, s, colour) => soft(suitPath(kind, cx, cy, s), colour);

  const note = (x, y, s, colour, pair = false, edge = 0) => {
    const head = (hx, hy) =>
        `M${num(hx - s * 0.36)},${num(hy)}a${num(s * 0.36)},${num(s * 0.28)} -20 1 0 ${num(s * 0.72)},0a${num(s * 0.36)},${num(s * 0.28)} -20 1 0 ${num(-s * 0.72)},0Z`,
      heads = pair ? head(x - s * 0.5, y) + head(x + s * 0.55, y - s * 0.2) : head(x, y),
      stems = pair
        ? `M${num(x - s * 0.16)},${num(y)}V${num(y - s * 1.25)}L${num(x + s * 0.89)},${num(y - s * 1.5)}V${num(y - s * 0.2)}M${num(x - s * 0.16)},${num(y - s * 0.95)}L${num(x + s * 0.89)},${num(y - s * 1.2)}`
        : `M${num(x + s * 0.34)},${num(y)}V${num(y - s * 1.4)}Q${num(x + s * 0.9)},${num(y - s * 1.2)} ${num(x + s * 0.86)},${num(y - s * 0.62)}`;
    return (
      (edge ? line(heads + stems, num(s * 0.2 + edge * 2)) : '') +
      soft(heads, colour) +
      line(stems, num(s * 0.2), colour)
    );
  };

  const bulbs = (points, radius = 4.6) =>
    `<g stroke="${INK}" stroke-width="1.8">${['a', 'b', 'c']
      .map(
        (name, k) =>
          `<g fill="var(--paere-${name}, var(--lys, #FFF3D6))">${points
            .filter((_, i) => i % 3 === k)
            .map(([x, y]) => `<circle cx="${num(x)}" cy="${num(y)}" r="${radius}"/>`)
            .join('')}</g>`,
      )
      .join('')}</g>`;

  const wedge = (cx, by, s = 1) =>
    bit(`M${num(cx - 17 * s)},${num(by)}H${num(cx + 17 * s)}V${num(by - 26 * s)}Z`, CHEESE, 2.4) +
    bit(rect(cx - 17 * s, by - 7 * s, cx + 17 * s, by), RIND, 2) +
    bit(disc(cx + 8 * s, by - 13 * s, 2.9 * s), RIND, 1.6);

  const smallBun = (cx, by, mood = '') =>
    bit(`M${cx - 15},${by}h30q3,-5 0,-9h-30q-3,4 0,9Z`, CRUST, 2.2) +
    bit(`M${cx - 18},${by - 8}l3,-4h30l3,4l-8,1l-4,4l-4,-4Z`, CHEESE, 2) +
    bit(`M${cx - 17},${by - 11}q-1,-19 17,-19q18,0 17,19Z`, BUN, 2.2) +
    bit(
      mood === 'kig'
        ? `M${cx - 4},${by - 20}h2M${cx + 7},${by - 20}h2M${cx - 1},${by - 15}h5`
        : `M${cx - 6},${by - 21}v2M${cx + 6},${by - 21}v2M${cx - 4},${by - 16}q4,${mood === 'grin' ? 6 : 3} 8,0`,
      'none',
      2,
    );

  const card = (x, y, w, h, turn, content = '') =>
    inked(
      bit(rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2), CREAM, 2.8) +
        content +
        `<path d="${suitPath('ruder', x - w / 2 + 7, y - h / 2 + 8, 3.6)}${suitPath('ruder', x + w / 2 - 7, y + h / 2 - 8, 3.6)}" fill="${ORANGE}" stroke="none"/>`,
      `rotate(${turn} ${num(x)} ${num(y)})`,
    );

  const die = (x, y, size, turn) => {
    const h = size / 2,
      k = h * 0.52;
    return inked(
      bit(rect(x - h, y - h, x + h, y + h), CHEESE, 2.8) +
        bit(
          [
            [-k, -k],
            [k, k],
            [0, 0],
            [-k, k],
            [k, -k],
          ]
            .map(([px, py]) => disc(x + px, y + py, size * 0.075))
            .join(''),
          RIND,
          1.6,
        ),
      `rotate(${turn} ${num(x)} ${num(y)})`,
    );
  };

  return {
    GLASS,
    SILL,
    RIND,
    rect,
    arch,
    disc,
    tint,
    marks,
    inked,
    bit,
    vault,
    vaultPath,
    snow,
    suitPath,
    suit,
    note,
    bulbs,
    wedge,
    smallBun,
    card,
    die,
  };
};
