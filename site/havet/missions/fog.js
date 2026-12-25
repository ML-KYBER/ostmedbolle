import { FOG, TASK } from '../game/lines.js';
import { distance } from '../game/places.js';
import { findPlace } from '../game/state.js';
import { ease } from '../sea/easing.js';
import { createAnswerLight } from './answer-light.js';
import { createSignBuoys } from './sign-buoys.js';

const ROUTE = [
  { turn: 1, away: 46 },
  { turn: -0.7, away: 37 },
  { turn: -1.9, away: 27 },
];
const REACHED = 11;
const OPENS = 24;
const GRADES = [
  ['bolle', 'bollen'],
  ['smor', 'smørret'],
  ['ost', 'osten'],
];

const shortOf = visit => {
  const missing = GRADES.filter(([grade]) => visit[grade] < 6).map(
    ([grade, word]) => `${(6 - visit[grade]).toFixed(1).replace('.', ',')} for ${word}`,
  );
  return missing.length > 1
    ? `${missing.slice(0, -1).join(', ')} og ${missing.at(-1)}`
    : (missing[0] ?? '');
};

export default (voyage, desk) => {
  const { ocean, radio, sound, hud, crew, gull, weather, places, docking } = voyage,
    { at } = ocean,
    rock = places.get('seks'),
    entry = Math.atan2(at.z - rock.z, at.x - rock.x),
    stops = ROUTE.map(({ turn, away }) => ({
      x: rock.x + Math.cos(entry + turn) * away,
      z: rock.z + Math.sin(entry + turn) * away,
    })),
    light = createAnswerLight(ocean),
    buoys = createSignBuoys({ ocean, stops, words: FOG.signs }),
    { bun } = rock.parts,
    rest = bun.position.clone();
  let next = 0,
    age = 0,
    due = 0,
    answered = -1,
    outside = 0,
    lift = 0,
    helped = false,
    scene = null;

  ocean.scene.add(light.sprite);
  desk.task(TASK.seks);
  radio.say(FOG.start, { urgent: true });
  const cheese = findPlace('seks');
  if (cheese) hud.pop(cheese);

  const goal = () => stops[next] ?? rock;

  const answer = () => {
    const way = goal();
    light.shine(way);
    const near = 1 - Math.min(1, distance(rock, at) / 80);
    sound.play('svar', { near });
    const far = distance(way, at) || 1;
    for (let i = 0; i < 3; i++)
      ocean.rings.add(
        at.x + ((way.x - at.x) / far) * (21 - i * 5),
        at.z + ((way.z - at.z) / far) * (21 - i * 5),
        { size: 4.6 - i * 0.9, life: 1.3 + i * 0.35, single: true },
      );
    if (answered === next) return;
    answered = next;
    radio.say(FOG.answers[Math.min(next, FOG.answers.length - 1)]);
  };

  const open = () => {
    scene = { step: 'ind', age: 0 };
    voyage.scene(true);
    desk.progress();
    sound.play('sekseren');
    const { x, z } = rock,
      { dock } = rock,
      out = { x: dock.x - x, z: dock.z - z },
      long = Math.hypot(out.x, out.z);
    ocean.view.setShot({
      eye: [
        x + (out.x / long) * 15 + (out.z / long) * 6,
        3.2,
        z + (out.z / long) * 15 - (out.x / long) * 6,
      ],
      aim: [x, 3.5, z],
      lens: 40,
      pace: 1.4,
    });
    docking.to(dock, Math.max(2.5, distance(at, dock) / 5.5), () => {
      scene = { step: 'klar', age: 0 };
      desk.task(TASK.fund);
      hud.setGoal(TASK.fund);
      hud.setNeedle(null, null);
      hud.ask([{ id: 'tag', label: FOG.land }], take);
    });
  };

  const take = () => {
    hud.ask(null);
    crew.jump();
    scene = { step: 'fund', age: 0 };
    sound.play('six');
    hud.name(FOG.found, '', 0, { low: true });
  };

  const snatch = () => {
    scene = { step: 'dyk', age: 0 };
    const spot = { x: rock.x, y: rest.y + 1.3, z: rock.z };
    gull.dive(spot, () => {
      scene = { step: 'vaek', age: 0 };
      sound.play('tyv');
      radio.say(FOG.gone, { urgent: true });
      gull.leave(at.heading + 2.4);
    });
  };

  const steps = {
    ind() {},
    klar() {},
    fund() {
      const share = Math.min(1, scene.age / 1.4);
      bun.position.y = rest.y + 1.3 * share * (2 - share);
      if (scene.age > 2.9) snatch();
    },
    dyk() {
      if (scene.age > 6) gull.jumpTo(rock.x, rest.y + 2, rock.z);
    },
    vaek() {
      bun.position.set(gull.at.x, gull.at.y - 1.15, gull.at.z);
      rock.model.group.worldToLocal(bun.position);
      bun.scale.setScalar(0.36);
      if (scene.age < 3.6) return;
      const { closest } = voyage.sixes;
      ocean.view.setShot(null);
      voyage.scene(false);
      desk.win({ perfect: !helped, helped }).then(() => voyage.onCard('postkort'));
      radio.tell([
        ...FOG.captain,
        ...(closest ? [FOG.berta({ ...closest, missing: shortOf(closest) })] : []),
      ]);
    },
  };

  const followSigns = () => {
    const away = distance(goal(), at);
    if (next < stops.length && away < REACHED) {
      next += 1;
      sound.play('klokke');
      desk.progress();
      due = 1.1;
    } else if (next === stops.length && away < OPENS) open();
  };

  const keepNear = dt => {
    if (distance(rock, at) <= 84) {
      outside = Math.min(outside, 0) + (outside < 0 ? dt : 0);
      return;
    }
    outside += dt;
    if (outside <= 2.5) return;
    outside = -12;
    radio.say(FOG.far);
    desk.fail();
  };

  return {
    spotNow: goal,
    help: {
      picture: answer,
      line() {
        radio.say(TASK.seks);
        answer();
      },
    },
    horn() {
      if (scene) return true;
      if (due <= 0 && light.left < 2.2) due = 0.55;
      return true;
    },
    skip() {
      helped = true;
      open();
    },
    update(dt, time) {
      age += dt;
      buoys.update(time);
      lift += ((scene ? 1 : 0) - lift) * ease(dt, 1.6);
      weather.lift(lift);
      if (due > 0) {
        due -= dt;
        if (due <= 0) answer();
      }
      light.update(dt, !scene);
      if (scene) {
        scene.age += dt;
        steps[scene.step]();
        return;
      }
      if (age > 6 && answered < 0 && due <= 0) hud.pulse('horn', true);
      if (answered >= 0) hud.pulse('horn', false);
      followSigns();
      keepNear(dt);
    },
    stop() {
      ocean.scene.remove(light.sprite);
      buoys.remove();
      bun.position.copy(rest);
      bun.scale.setScalar(1);
      hud.pulse('horn', false);
      setTimeout(() => gull.follow(), 9000);
    },
  };
};
