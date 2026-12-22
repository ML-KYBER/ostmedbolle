import { ball, createModel } from '../models/kit.js';
import { KRAKEN, TASK } from '../game/lines.js';
import { near } from '../sea/creature.js';

const SCARES = 3;
const WARN = 1.75;
const TOUCH = 2.3;
const REACH = 66;

const bunModel = () => {
  const model = createModel().add(ball(0.62, 14, 9).scale(1, 0.72, 1), '#e8a552', { line: 2.2 });
  for (const [x, z] of [
    [0.1, 0.1],
    [-0.2, 0.22],
    [0.24, -0.16],
    [-0.12, -0.24],
    [0.32, 0.2],
  ])
    model.add(ball(0.055, 5, 4), '#fff1c4', { at: [x, 0.42, z], line: 0 });
  return model.build();
};

export default (voyage, desk) => {
  const { ocean, radio, sound, hud, crew, places } = voyage,
    { at } = ocean,
    beast = voyage.beast(),
    { head, arms } = beast,
    home = places.get('storm'),
    plans = new Map();
  let phase = 'ankomst',
    age = 0,
    scares = 0,
    touches = 0,
    misses = 0,
    armRest = 1.2,
    safe = 0,
    gust = 0,
    ripple = 0,
    given = null,
    thanked = false;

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
      const turn = at.heading + (tries % 2 ? 1 : -1) * tries * 0.22,
        spot = { x: at.x - Math.sin(turn) * away, z: at.z - Math.cos(turn) * away };
      if (ocean.shore.at(spot.x, spot.z) > 6.5 && near(spot, home) < 74) return spot;
    }
    return { x: home.x + 26, z: home.z + 26 };
  };

  const dropArms = pace => {
    for (const arm of arms) beast.sink(arm, pace);
    for (const plan of plans.values()) plan.over = true;
  };

  const lash = () => {
    const arm = arms.find(one => one.rise < 0.04 && !plans.has(one));
    if (!arm) return;
    const lead = WARN * (0.75 + Math.random() * 0.4),
      off = 1 + Math.random() * 3.4,
      way = Math.random() * Math.PI * 2,
      x = at.x - Math.sin(at.heading) * at.speed * lead + Math.cos(way) * off,
      z = at.z - Math.cos(at.heading) * at.speed * lead + Math.sin(way) * off;
    if (ocean.shore.at(x, z) < 2.6 || near({ x, z }, head) < 5) return;
    plans.set(arm, { x, z, age: 0, up: false, over: false, dark: 0 });
  };

  const hurt = arm => {
    if (safe > 0) return;
    safe = 2.2;
    touches += 1;
    const dx = at.x - arm.x,
      dz = at.z - arm.z,
      far = Math.hypot(dx, dz) || 1;
    at.x += (dx / far) * 1.6;
    at.z += (dz / far) * 1.6;
    at.speed *= -0.45;
    at.heading += (Math.random() < 0.5 ? -1 : 1) * 0.35;
    sound.play('stoed');
    ocean.rings.add(at.x, at.z, { size: 4.5 });
    crew.jump();
    radio.say(KRAKEN.hurt[(touches - 1) % KRAKEN.hurt.length], { urgent: true });
    if (touches % 2 === 0) desk.fail();
  };

  const moveArms = dt => {
    const warn = WARN + desk.easy() * 0.5;
    for (const [arm, plan] of [...plans]) {
      plan.age += dt;
      const wanted = plan.over || plan.age > warn + 3.4 ? 0 : 0.62;
      plan.dark += (wanted - plan.dark) * Math.min(1, dt * 4);
      beast.darken(arm.i, plan.x, plan.z, 1.6 + Math.min(1, plan.age / warn) * 2.6, plan.dark);
      if (!plan.up && !plan.over && plan.age > warn) {
        plan.up = true;
        const turn = Math.atan2(-(at.z - plan.z), at.x - plan.x);
        beast.raise(arm, { x: plan.x, z: plan.z, sweep: 0.55, curl: 0.7, turn });
        ocean.rings.add(plan.x, plan.z, { size: 6, life: 1.3 });
        sound.play('plask', { size: 0.8 });
      }
      if (plan.up && (plan.over || plan.age > warn + 3)) beast.sink(arm);
      if (arm.rise > 0.3 && Math.hypot(arm.x - at.x, arm.z - at.z) < TOUCH) hurt(arm);
      if ((plan.over || plan.age > warn + 3) && arm.rise < 0.04 && plan.dark < 0.02) {
        beast.darken(arm.i, 9999, 9999, 1, 0);
        plans.delete(arm);
      }
    }
  };

  const scare = () => {
    scares += 1;
    hud.pulse('horn', false);
    sound.play('forskraek');
    beast.show(null, 1, 'forskraekket');
    dropArms(0.2);
    radio.say(KRAKEN.hits[scares - 1], { urgent: true });
    for (let i = 0; i < 3; i++)
      ocean.rings.add(head.x, head.z, { size: 6 + i * 4, life: 1 + i * 0.4 });
    desk.progress();
    desk.task(TASK.storm(scares));
    go(scares >= SCARES ? 'graad' : 'forskraekket');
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
      if (armRest <= 0 && near(at, home) < 86) {
        armRest = (scares === 2 ? 1.15 : 1.55) + desk.easy() * 0.5;
        lash();
      }
      if (age > 9.5 - scares && near(at, head) < REACH - 8) {
        dropArms(0.35);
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
      if (age > 0.75 && age - dt <= 0.75 && (scares === 0 || misses > 0))
        radio.say(KRAKEN.breath, { urgent: true });
      if (age < 4.4 + desk.easy() * 1.1) return;
      hud.pulse('horn', false);
      misses += 1;
      gust = 1.5;
      sound.play('kraken');
      if (misses % 2 === 0) desk.fail();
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
      given.age += dt / 1.1;
      const share = Math.min(1, given.age),
        y = 1.8 + share * 0.4 + Math.sin(share * Math.PI) * 4;
      given.bun.position.set(at.x + (head.x - at.x) * share, y, at.z + (head.z - at.z) * share);
      given.bun.rotation.x += dt * 5;
      given.bun.visible = share < 0.97;
      if (share >= 1 && !thanked) {
        thanked = true;
        sound.play('ost');
        beast.show(null, 1, 'glad');
        radio.say(KRAKEN.thanks, { who: 'krakost', urgent: true });
        arms.slice(0, 2).forEach((arm, i) => {
          const side = i ? 1 : -1,
            turn = head.turn;
          beast.raise(arm, {
            x: head.x + Math.cos(turn) * side * 5.4,
            z: head.z - Math.sin(turn) * side * 5.4,
            rise: 0.6,
            sweep: -0.1,
            curl: 1.5,
            turn: turn + (side > 0 ? Math.PI : 0),
            pace: 0.5,
          });
        });
      }
      if (thanked) home.live.calm = Math.min(1, home.live.calm + dt * 0.3);
      if (given.age < 4.4) return;
      ocean.view.setShot(null);
      voyage.scene(false);
      phase = 'slut';
      desk.win({ perfect: touches === 0 });
    },
    slut() {},
  };

  const give = () => {
    voyage.scene(true);
    const bun = bunModel(),
      dx = head.x - at.x,
      dz = head.z - at.z,
      far = Math.hypot(dx, dz) || 1,
      sx = -dz / far,
      sz = dx / far;
    ocean.scene.add(bun);
    given = { bun, age: 0 };
    if (ocean.camera.aspect > 1)
      ocean.view.setShot({
        eye: [at.x + dx * 0.25 + sx * 15, 5.2, at.z + dz * 0.25 + sz * 15],
        aim: [at.x + dx * 0.62, 2.4, at.z + dz * 0.62],
        lens: 44,
        pace: 0.7,
      });
    sound.play('hjul');
    crew.jump();
    go('gave');
  };

  return {
    spotNow: () => ({ x: head.x, z: head.z, phase, scares, touches }),
    help: {
      picture() {
        if (phase === 'arme') age += 4;
      },
      line: () => radio.say(phase === 'graad' ? KRAKEN.give : KRAKEN.how),
    },
    prompt() {
      if (phase !== 'graad' || age < 1.6 || near(at, head) > 20) return null;
      return { choices: [{ id: 'giv', label: KRAKEN.give }], action: give };
    },
    horn() {
      if (phase !== 'aande' || near(at, head) > REACH) return false;
      scare();
      return true;
    },
    skip() {
      scares = SCARES;
      touches = Math.max(1, touches);
      dropArms(0.3);
      beast.show(head.rise > 0.1 ? null : spotAhead(17), 1, 'trist');
      go('graad');
    },
    update(dt) {
      age += dt;
      safe -= dt;
      steps[phase](dt);
      moveArms(dt);
      if (gust > 0) {
        gust -= dt;
        const dx = at.x - head.x,
          dz = at.z - head.z,
          far = Math.hypot(dx, dz) || 1;
        at.x += (dx / far) * 9 * dt * gust;
        at.z += (dz / far) * 9 * dt * gust;
        if (Math.random() < dt * 14) {
          const share = Math.random();
          ocean.rings.add(head.x + dx * share, head.z + dz * share, { size: 2.4, life: 0.8 });
        }
      }
    },
    stop() {
      hud.pulse('horn', false);
      if (given) ocean.scene.remove(given.bun);
      beast.hide();
      beast.busy = false;
      if (phase !== 'slut') home.live.calm = 0;
    },
  };
};
