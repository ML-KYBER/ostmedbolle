import { KRAKEN, TASK } from '../game/lines.js';
import { distance } from '../game/places.js';
import { createGift } from './gift.js';
import { createTentacles } from './tentacles.js';

const SCARES = 3;
const REACH = 66;

export default (voyage, desk) => {
  const { ocean, radio, sound, hud, crew, places } = voyage;
  const { at } = ocean;
  const beast = voyage.beast();
  const { head } = beast;
  const home = places.get('storm');
  const gift = createGift({ voyage, beast });
  const count = { scares: 0, touches: 0, misses: 0 };
  let phase = 'ankomst';
  let age = 0;
  let armRest = 1.2;
  let gust = 0;
  let ripple = 0;

  beast.hide();
  beast.busy = true;
  desk.task(TASK.storm(0));
  radio.tell([KRAKEN.start, KRAKEN.how]);

  const go = next => {
    phase = next;
    age = 0;
  };

  const spotAhead = (away = 25) => {
    for (let tries = 0; tries < 14; tries++) {
      const turn = at.heading + (tries % 2 ? 1 : -1) * tries * 0.22;
      const spot = { x: at.x - Math.sin(turn) * away, z: at.z - Math.cos(turn) * away };
      if (ocean.shore.at(spot.x, spot.z) > 6.5 && distance(spot, home) < 74) return spot;
    }
    return { x: home.x + 26, z: home.z + 26 };
  };

  const tentacles = createTentacles({
    voyage,
    beast,
    easy: desk.easy,
    onHurt() {
      count.touches += 1;
      crew.jump();
      radio.say(KRAKEN.hurt[(count.touches - 1) % KRAKEN.hurt.length], { urgent: true });
      if (count.touches % 2 === 0) desk.fail();
    },
  });

  const scare = () => {
    count.scares += 1;
    hud.pulse('horn', false);
    sound.play('forskraek');
    beast.show(null, 1, 'forskraekket');
    tentacles.drop(0.2);
    radio.say(KRAKEN.hits[count.scares - 1], { urgent: true });
    for (let i = 0; i < 3; i++)
      ocean.rings.add(head.x, head.z, { size: 6 + i * 4, life: 1 + i * 0.4 });
    desk.progress();
    desk.task(TASK.storm(count.scares));
    go(count.scares >= SCARES ? 'graad' : 'forskraekket');
  };

  const steps = {
    ankomst() {
      if (age > 0.6) beast.show(spotAhead(), 1, 'vred');
      if (age > 0.7 && ripple <= 0) {
        ripple = 9;
        sound.play('kraken');
        ocean.rings.add(head.x, head.z, { size: 9, life: 1.6 });
      }
      if (age > 4.6) go('arme');
    },
    arme(dt) {
      beast.show(null, 0.36, 'vred');
      beast.drift(spotAhead(27), 4.5, dt);
      armRest -= dt;
      if (armRest <= 0 && distance(at, home) < 86) {
        armRest = (count.scares === 2 ? 1.15 : 1.55) + desk.easy() * 0.5;
        tentacles.lash();
      }
      if (age > 9.5 - count.scares && distance(at, head) < REACH - 8) {
        tentacles.drop(0.35);
        beast.show(null, 1, 'vred');
        sound.play('aande');
        go('aande');
      }
    },
    aande(dt) {
      ripple -= dt;
      if (ripple <= 0) {
        ripple = 0.42;
        ocean.rings.add(head.x, head.z, { size: 1.5, start: 11, life: 0.9 });
      }
      if (age > 0.7) hud.pulse('horn', true);
      if (age > 0.75 && age - dt <= 0.75 && (count.scares === 0 || count.misses > 0))
        radio.say(KRAKEN.breath, { urgent: true });
      if (age < 4.4 + desk.easy() * 1.1) return;
      hud.pulse('horn', false);
      count.misses += 1;
      gust = 1.5;
      sound.play('kraken');
      if (count.misses % 2 === 0) desk.fail();
      go('puster');
    },
    puster() {
      if (age > 1.8) go('arme');
    },
    forskraekket() {
      if (age > 1.1) beast.show(null, 0.36, 'vred');
      if (age > 2.6) go('arme');
    },
    graad() {
      beast.show(null, 1, age < 1.2 ? 'forskraekket' : 'trist');
      home.live.calm = Math.min(0.55, age * 0.16);
      if (age > 1.5) desk.task(KRAKEN.give, { x: head.x, z: head.z, how: KRAKEN.give });
    },
    gave(dt) {
      if (!gift.update(dt)) return;
      phase = 'slut';
      desk.win({ perfect: count.touches === 0 });
    },
    slut() {},
  };

  const blow = dt => {
    gust -= dt;
    const dx = at.x - head.x;
    const dz = at.z - head.z;
    const far = Math.hypot(dx, dz) || 1;
    at.x += (dx / far) * 9 * dt * gust;
    at.z += (dz / far) * 9 * dt * gust;
    if (Math.random() >= dt * 14) return;
    const share = Math.random();
    ocean.rings.add(head.x + dx * share, head.z + dz * share, { size: 2.4, life: 0.8 });
  };

  const give = () => {
    gift.give();
    go('gave');
  };

  return {
    spotNow: () => ({ x: head.x, z: head.z, phase, scares: count.scares, touches: count.touches }),
    help: {
      picture() {
        if (phase === 'arme') age += 4;
      },
      line: () => radio.say(phase === 'graad' ? KRAKEN.give : KRAKEN.how),
    },
    prompt() {
      if (phase !== 'graad' || age < 1.6 || distance(at, head) > 20) return null;
      return { choices: [{ id: 'giv', label: KRAKEN.give }], action: give };
    },
    horn() {
      if (phase !== 'aande' || distance(at, head) > REACH) return false;
      scare();
      return true;
    },
    skip() {
      count.scares = SCARES;
      count.touches = Math.max(1, count.touches);
      tentacles.drop(0.3);
      beast.show(head.rise > 0.1 ? null : spotAhead(17), 1, 'trist');
      go('graad');
    },
    update(dt) {
      age += dt;
      steps[phase](dt);
      tentacles.update(dt);
      if (gust > 0) blow(dt);
    },
    stop() {
      hud.pulse('horn', false);
      gift.remove();
      beast.hide();
      beast.busy = false;
      if (phase !== 'slut') home.live.calm = 0;
    },
  };
};
