import { FOG, GOALS, STUCK } from '../game/lines.js';
import { distance } from '../game/places.js';
import { isDone, sixes, tell } from '../game/state.js';
import { createCoach } from '../missions/coach.js';

const MODULES = {
  hvede: () => import('../missions/flour.js'),
  sael: () => import('../missions/seals.js'),
  vrag: () => import('../missions/wreck.js'),
  storm: () => import('../missions/kraken.js'),
  seks: () => import('../missions/fog.js'),
};
const TRIGGER = { sael: 66, vrag: 50, storm: 82, seks: 80 };
const LEAVE = { sael: 120, vrag: 100, storm: 155, seks: 112 };
const FOG_WALL = 74;

export const createMissions = voyage => {
  const { ocean, radio, tries, goal, hud, glasses } = voyage;
  const { places, at } = ocean;
  const ready = new Map();
  const asleep = new Set();
  let live = null;
  let id = null;
  let loading = false;
  let offer = null;
  let coach = null;
  let shutRest = 0;

  const load = name => {
    if (!ready.has(name))
      ready.set(
        name,
        MODULES[name]()
          .then(module => module.default)
          .catch(error => {
            ready.delete(name);
            throw error;
          }),
      );
    return ready.get(name);
  };

  const end = () => {
    live?.stop?.();
    live = null;
    id = null;
    offer = null;
    coach = null;
    goal.setTask(voyage.freight ?? null);
    glasses.only(null);
    hud.setPull(0, 0);
  };

  const desk = {
    easy: () => tries.easy(id),
    task(short, extra = {}) {
      goal.setTask({ id: `opgave-${id}`, x: null, z: null, how: GOALS[id].how, short, ...extra });
    },
    progress: () => coach?.progress(),
    fail(otherwise) {
      const count = tries.fail(id);
      if (count === 2) radio.say(STUCK.gentler);
      if (count % 3 !== 0) {
        otherwise?.();
        return count;
      }
      radio.say(STUCK.skipOffer);
      offer = {
        choices: [
          { id: 'ja', label: STUCK.skipYes },
          { id: 'nej', label: STUCK.skipNo, soft: true },
        ],
        action(choice) {
          offer = null;
          if (choice !== 'ja') {
            otherwise?.();
            return;
          }
          radio.say(STUCK.skipDone, { urgent: true });
          if (live?.skip) live.skip();
          else desk.win({ helped: true });
        },
      };
      return count;
    },
    win(result) {
      const name = id;
      end();
      return voyage.finish(name, result);
    },
    stop: end,
  };

  const start = async name => {
    if (live || loading) return false;
    loading = true;
    try {
      const make = await load(name);
      if (live || voyage.busy) return false;
      id = name;
      live = make(voyage, desk);
      coach = createCoach(live.help);
      voyage.pilot.stop();
      return true;
    } catch (error) {
      return false;
    } finally {
      loading = false;
    }
  };

  const keepOut = dt => {
    const fog = places.get('seks');
    const away = distance(fog, at);
    shutRest -= dt;
    if (away > FOG_WALL || !away) return;
    const push = (FOG_WALL - away) / away;
    at.x += (at.x - fog.x) * push * Math.min(1, dt * 3);
    at.z += (at.z - fog.z) * push * Math.min(1, dt * 3);
    at.speed *= Math.exp(-dt * 1.4);
    if (shutRest > 0) return;
    shutRest = 16;
    voyage.takeOver();
    radio.say(FOG.shut({ count: sixes().length }), { urgent: true });
  };

  const sleepers = () => {
    for (const name of asleep)
      if (distance(places.get(name), at) > TRIGGER[name] + 30) asleep.delete(name);
  };

  const byNearness = () => {
    for (const [name, reach] of Object.entries(TRIGGER)) {
      if (isDone(name) || asleep.has(name)) continue;
      if (name === 'seks' && sixes().length < 3) continue;
      if (voyage.pilot.active && voyage.bound !== name) continue;
      if (distance(places.get(name), at) < reach) {
        start(name);
        return;
      }
    }
  };

  return {
    get active() {
      return live !== null;
    },
    get id() {
      return id;
    },
    get live() {
      return live;
    },
    preload() {
      const next = ['sael', 'vrag', 'storm', 'hvede', 'seks'].filter(name => !isDone(name));
      setTimeout(() => next.forEach(name => load(name).catch(() => {})), 4000);
    },
    start,
    desk,
    quit() {
      if (!live) return;
      if (TRIGGER[id]) asleep.add(id);
      end();
    },
    prompt: () => offer ?? live?.prompt?.() ?? null,
    marks: () => live?.marks?.() ?? [],
    horn: () => live?.horn?.() ?? false,
    press: down => live?.press?.(down) ?? false,
    pick: (kind, thing) => live?.pick?.(kind, thing),
    seen: one => live?.seen?.(one) ?? false,
    arrive: name => live?.arrive?.(name) ?? false,
    update(dt, time) {
      if (!live) {
        if (voyage.busy || voyage.docking.busy) return;
        if (!isDone('seks') && sixes().length < 3) keepOut(dt);
        sleepers();
        byNearness();
        return;
      }
      live.update(dt, time);
      if (!live || voyage.busy) return;
      if (!offer) coach?.update(dt);
      const far = LEAVE[id];
      if (far && distance(places.get(id), at) > far) {
        tell(`${id}-set`);
        asleep.add(id);
        end();
      }
    },
  };
};
