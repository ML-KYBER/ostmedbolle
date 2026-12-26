import { SEALS, TASK } from '../game/lines.js';
import { ease } from '../sea/easing.js';

const RANGE = 32;
const STARTLE = 0.45;
const PHOTOS = 3;

export default (voyage, desk) => {
  const { ocean, radio, sound, hud, glasses, wildlife } = voyage;
  const { at } = ocean;
  const { seals } = wildlife;
  const hush = ocean.water.uniforms.uHush.value;
  const taken = new Set();
  const before = seals.all.map(one => one.range);
  const startled = new Map();
  let noise = 6;
  let show = 0;
  let dives = 0;
  let rest = 0;
  let told = false;
  let coming = null;

  seals.all.forEach(one => (one.range = RANGE));
  const left = () => seals.all.filter(one => !taken.has(one));
  const ready = () => left().filter(one => one.under <= 0.2);
  glasses.only(ready);
  desk.task(TASK.sael(0));
  radio.tell([SEALS.start, SEALS.how]);
  sound.play('seal');

  const nearest = () =>
    ready()
      .filter(one => one.away < RANGE - 1)
      .sort((a, b) => a.away - b.away)[0];

  return {
    help: {
      picture() {
        const one = left()[0];
        if (!one) return;
        seals.bark();
        ocean.rings.add(one.x, one.z, { size: 4.5, life: 2 });
      },
      line: () => radio.say(SEALS.how),
    },
    prompt() {
      if (glasses.on || !nearest()) return null;
      return {
        choices: [{ id: 'kig', label: SEALS.snap }],
        action: () => glasses.open(),
      };
    },
    marks: () =>
      glasses.on ? [] : left().map(({ x, y, z }) => ({ x, y: y + 1.9, z, text: '', kind: 'sael' })),
    seen(one) {
      if (!seals.all.includes(one) || taken.has(one)) return false;
      const line = SEALS.shot[taken.size % SEALS.shot.length];
      taken.add(one);
      hud.flash();
      sound.play('photo');
      radio.say(line, { urgent: true });
      desk.progress();
      desk.task(TASK.sael(taken.size));
      if (taken.size === PHOTOS) {
        glasses.close();
        coming = setTimeout(() => desk.win({ perfect: dives === 0 }), 900);
      } else if (!nearest()) setTimeout(() => glasses.close(), 700);
      return true;
    },
    update(dt) {
      const loud = 5 + Math.abs(at.speed) * (3.1 - desk.easy() * 0.5);
      noise += (loud - noise) * ease(dt, loud > noise ? 0.22 : 0.5);
      show += ((taken.size < PHOTOS ? 1 : 0) - show) * ease(dt, 0.6);
      hush.set(at.x, at.z, noise, show * 0.9);
      rest -= dt;
      for (const one of ready()) {
        const close = Math.hypot(one.x - at.x, one.z - at.z) < noise;
        const held = Math.max(0, (startled.get(one) ?? 0) + (close ? dt : -dt * 2));
        startled.set(one, held);
        if (held < STARTLE) continue;
        startled.set(one, 0);
        seals.dive(one, 8);
        dives += 1;
        if (rest <= 0) {
          rest = 7;
          told = false;
          radio.say(SEALS.loud, { urgent: true });
          desk.fail();
        }
      }
      if (dives && !told && rest < -1 && left().every(one => one.under <= 0)) {
        told = true;
        radio.say(SEALS.back);
      }
    },
    stop() {
      clearTimeout(coming);
      hush.w = 0;
      seals.all.forEach((one, i) => (one.range = before[i]));
      if (glasses.on) glasses.close();
    },
  };
};
