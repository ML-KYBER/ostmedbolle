import { check } from './common.mjs';

const PHONE = { width: 390, height: 844 };
const SIZES = [
  { width: 320, height: 640 },
  PHONE,
  { width: 900, height: 800 },
  { width: 1280, height: 800 },
];

/** Runs in the page: the buttons and prints that leave their box, or sit on something else. */
function misplaced(box) {
  const outer = box.getBoundingClientRect();
  const all = [...box.querySelectorAll('.btn, .aftryk-felt, .sub, .stat')].map(node => ({
    text: node.textContent.trim().slice(0, 24),
    kind: ['btn', 'aftryk-felt'].find(name => node.classList.contains(name)) ?? 'text',
    ...node.getBoundingClientRect().toJSON(),
  }));
  const shown = all.filter(part => part.width > 0);
  const main = shown.filter(part => part.kind !== 'text');
  const touch = (a, b) =>
    Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
    Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom) < 4;
  return [
    ...main
      .filter(part => part.left < outer.left || part.right > Math.min(outer.right, innerWidth))
      .map(part => `"${part.text}" is cut off`),
    ...main.flatMap((part, i) =>
      [...main.slice(i + 1), ...shown.filter(other => other.kind === 'text')]
        .filter(other => touch(part, other))
        .map(other => `"${part.text}" sits on "${other.text}"`),
    ),
  ];
}

/** Everything in the box has its place, from the smallest phone to a computer. */
export async function fits(page, name, box) {
  const wrong = [];
  for (const size of SIZES) {
    await page.setViewportSize(size);
    const found = await page.locator(box).evaluate(misplaced);
    wrong.push(...found.map(text => `${size.width}: ${text}`));
  }
  await page.setViewportSize(PHONE);
  check(`layout: ${name}, from 320 to 1280 px`, wrong.length === 0, wrong.join(', '));
}
