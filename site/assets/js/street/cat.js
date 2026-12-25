const REACH = 1.4;
const STEPS = 4;
const SHIFT = 9;

export function setupCat(world) {
  const cat = world.strip.querySelector('.liv-kat');
  const eyes = cat?.querySelector('.oejne');
  if (!eyes) return {};
  const host = cat.closest('.univers-kort > li');
  let x = null;
  let shown = 0;

  const look = () => {
    if (host.classList.contains('ude')) return;
    x ??= world.spot(cat);
    const turn = Math.max(-1, Math.min(1, (world.walkerAt() - x) / (world.unit() * REACH)));
    const step = Math.round(turn * STEPS) / STEPS;
    if (step === shown) return;
    shown = step;
    eyes.style.transform = `translate(${(step * SHIFT).toFixed(1)}%, ${Math.abs(step) < 1 ? 3 : 0}%)`;
  };
  world.onStep(look);
  world.onResize(() => (x = null));

  return {
    kat: {
      show: look,
      dispose() {
        eyes.style.removeProperty('transform');
      },
    },
  };
}
