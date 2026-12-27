import { tabStorage } from '../core/storage.js';
import { clamp } from '../core/numbers.js';

const TO_SEA = 'bmo-til-havet';

const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function setupWalkOut({ section, strip, walker, link, barrier, layer, walk, way, goal }) {
  let leaving = false;
  let running = [];
  let frame = 0;

  const settle = () => {
    const was = leaving;
    cancelAnimationFrame(frame);
    running.forEach(animation => animation.cancel());
    running = [];
    leaving = false;
    section.classList.remove('havn-ud');
    walker.classList.remove('gaar', 'baglaens');
    return was;
  };

  const glide = (to, time) =>
    new Promise(resolve => {
      const from = walk.at;
      const began = performance.now();
      const step = now => {
        const t = clamp((now - began) / time, 0, 1);
        walk.jumpTo(from + (to - from) * ease(t));
        if (t < 1) frame = requestAnimationFrame(step);
        else resolve();
      };
      frame = requestAnimationFrame(step);
    });

  const plunge = time => {
    const man = walker.getBoundingClientRect();
    const bar = barrier.getBoundingClientRect();
    const [x, y, originX, originY] = goal();
    const feet = [man.left + man.width / 2, man.bottom];
    const over = bar.left + bar.width / 2 - feet[0];
    const slide = factor => [
      { translate: '0 0' },
      { translate: `${section.clientWidth * factor}px 0` },
    ];
    walker.classList.add('gaar');
    walker.classList.remove('baglaens');
    const away = {
      duration: time * 0.72,
      delay: time * 0.28,
      easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)',
      fill: 'forwards',
    };
    layer.style.transformOrigin = `${originX}px ${originY}px`;
    running = [
      walker.animate(
        [
          { translate: '0 0', scale: 1, opacity: 1 },
          {
            translate: `${over * 0.6}px ${-bar.height * 1.35}px`,
            scale: 1,
            opacity: 1,
            offset: 0.2,
          },
          {
            translate: `${over - bar.width * 0.25}px ${-bar.height * 0.45}px`,
            scale: 0.86,
            opacity: 1,
            offset: 0.42,
          },
          { opacity: 1, offset: 0.86 },
          { translate: `${x - feet[0]}px ${y - feet[1]}px`, scale: 0.3, opacity: 0 },
        ],
        { duration: time, fill: 'forwards' },
      ),
      strip.animate(slide(1), away),
      section.querySelector('.gade-forgrund').animate(slide(1.3), away),
      layer.animate([{ scale: 1 }, { scale: 1.16 }], { ...away, easing: 'ease-in' }),
    ];
    return running[0].finished;
  };

  const leave = async () => {
    leaving = true;
    tabStorage.set(TO_SEA, '1');
    section.classList.add('havn-ud');
    section.dispatchEvent(new CustomEvent('street:leave'));
    const total = section.clientWidth < 700 ? 1300 : 1600;
    const far = walk.at - way.floor > 4;
    const walked = far ? total * 0.42 : 0;
    try {
      if (far) await glide(way.floor, walked);
      await plunge(total - walked);
    } catch {
      return;
    }
    if (leaving) location.assign(link.href);
  };

  return { leave, settle, leaving: () => leaving };
}
