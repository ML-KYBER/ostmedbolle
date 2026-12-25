import { addCheese, cheeseBank } from '../../assets/js/cheese/bank.js';
import { wornHat } from '../../assets/js/kiosk/hats.js';
import { dayKey, freightFor } from '../game/daily.js';
import { FACTS } from '../game/facts.js';
import { createGoal } from '../game/goal.js';
import { createHelp, createTries } from '../game/help.js';
import { DONE, GOALS, KRAKEN, LAND, RADIO, STUCK } from '../game/lines.js';
import { SIXES, bearing, distance } from '../game/places.js';
import * as state from '../game/state.js';
import { createReward } from '../hud/reward.js';
import { createBeam } from './beam.js';
import { createBorders } from './borders.js';
import { createControls } from './controls.js';
import { createCrew } from './crew.js';
import { createDirector } from './director.js';
import { createDrift } from './drift.js';
import { createFilm } from './film.js';
import { createFriend } from './friend.js';
import { createGlasses } from './glasses.js';
import { createGull } from './gull.js';
import { createLamp } from './lamp.js';
import { createMissions } from './mission-desk.js';
import { angleTo } from './motion.js';
import { createOcean } from './ocean.js';
import { createPickups } from './pickups.js';
import { createDocking, createPilot } from './pilot.js';
import { createRoller } from './roller.js';
import { createShorecraft } from './shorecraft.js';
import { createStall } from './stall.js';
import { createSteering } from './steering.js';
import { createStory } from './story.js';
import { createTags } from './tags.js';
import { createTraffic } from './traffic.js';
import { createWeather } from './weather.js';
import { createWildlife } from './wildlife.js';

const SIX_LINES = [RADIO.sixOne, RADIO.sixTwo, RADIO.sixThree];
const BOUGHT = ['koeb', 'pynt', 'fane'];
const AGROUND = { free: 3.2, mission: 5.5 };

export const createVoyage = async options => {
  const { canvas, hud, radio, sound, still, sixes, onLost, onBack, onStep } = options,
    used = { horn: false };
  let bumps = 0,
    knocks = 0;
  const ocean = await createOcean({
    canvas,
    onLost,
    onBack,
    onStep,
    onBump: ashore => {
      sound.play('stoed');
      if (radio.talking) return;
      if (ashore) radio.say(RADIO.bump[bumps++ % RADIO.bump.length]);
      else radio.say(RADIO.knock[knocks++ % RADIO.knock.length]);
    },
  });
  const { at, places, motion, view } = ocean,
    voyage = {
      ...options,
      ocean,
      at,
      places,
      used,
      crew: createCrew({ ocean }),
      gull: createGull({ ocean, sound }),
      traffic: createTraffic({ ocean, sound }),
      weather: await createWeather({ ocean, sound, still }),
      pilot: createPilot({ ocean }),
      docking: createDocking({ ocean }),
      goal: createGoal(),
      tries: createTries(),
      roller: createRoller({ ocean, sound }),
      stall: createStall({ ocean }),
      reward: createReward({ sound }),
      night: false,
      busy: false,
      out: false,
      bound: null,
      carried: false,
      offer: null,
      freight: null,
      helm: null,
    },
    { crew, gull, traffic, weather, pilot, docking, goal, tries, roller, stall, reward } = voyage,
    beam = createBeam({ ocean, still }),
    lamp = createLamp({ ocean }),
    story = createStory({ radio, hud, used });
  await crew.wear(wornHat());

  const pickups = createPickups(voyage),
    controls = createControls(voyage),
    friend = createFriend(voyage);
  Object.assign(voyage, {
    cheer: pickups.cheer,
    act: controls.act,
    horn: controls.horn,
    takeOver: controls.takeOver,
    setCourse: controls.setCourse,
    beast: friend.beast,
    wildlife: createWildlife({
      ocean,
      sound,
      onSplit: first => {
        if (first) state.tell('hollandaise');
        radio.say(FACTS.hollandaise.line);
      },
    }),
    steering: createSteering({
      surface: canvas,
      thumb: document.getElementById('tommel'),
      onAction: controls.act,
    }),
    drift: createDrift({ ocean, onPick: pickups.pick }),
  });
  const { wildlife, steering, drift } = voyage;
  voyage.glasses = createGlasses({
    ocean,
    steering,
    hud,
    sound,
    animals: wildlife.all,
    onLogged: pickups.logged,
  });
  voyage.director = createDirector({ ocean, wildlife, drift, traffic, weather, stall });
  voyage.help = createHelp({
    onNudge(target, round) {
      gull.show(target);
      radio.say(round === 1 ? STUCK.gull : STUCK.gullAgain);
    },
    onOffer(target) {
      radio.say(target.how);
      voyage.offer = { target, left: 14 };
    },
  });
  voyage.missions = createMissions(voyage);
  const { glasses, director, help, missions } = voyage,
    borders = createBorders(voyage),
    shorecraft = createShorecraft(voyage),
    tags = createTags(voyage);

  const applyState = () => {
    const now = state.sea(),
      { isDone } = state;
    ocean.dress(now.wear, { lantern: state.owns('lanterne'), net: state.owns('net') });
    drift.setNet(state.owns('net'));
    motion.setButtered(isDone('smoer'));
    SIXES.forEach((id, i) => ocean.boat.parts.six(i, isDone(id)));
    Object.assign(places.get('havn').live, { built: state.built(), awake: isDone('ost') });
    places.get('fyr').live.lit = isDone('fyr');
    for (const id of [...SIXES, 'vrag']) places.get(id).live.done = isDone(id);
    places.get('storm').live.calm = isDone('storm') ? 1 : 0;
    places.get('seks').live.taken = isDone('seks');
    stall.setOpen(isDone('fyr'));
    weather.lift(isDone('seks') ? 0.45 : 0);
    traffic.launch();
    hud.setSixes(state.sixes());
    hud.setBank(cheeseBank());
  };

  const targetOf = current => {
    const place = places.get(current.to ?? current.id);
    return place?.model && current.x === place.x ? { ...current, ...place.dock } : current;
  };

  const followWheel = () => {
    const wheel = drift.wheel(),
      away = wheel ? distance(wheel, at) : Infinity;
    if (gull.mode === 'foelg' && away < 130 && away > 20) gull.circle(wheel);
    else if (gull.mode === 'kreds' && away > 160) gull.follow();
  };

  let tagged = 0,
    pushed = 0,
    film = null;

  const atHelm = (dt, current, target, way) => {
    borders.discover();
    const open = !missions.active && !glasses.on,
      calm = open && !pilot.active;
    if (!calm) help.event();
    help.pause(!calm || voyage.offer !== null || radio.talking);
    help.update(dt, target, at);
    director.update(dt, open && at.speed > 1);
    followWheel();
    shorecraft.update(dt);
    const animal = glasses.on ? null : glasses.nearby(),
      known = target.x !== null;
    hud.pulse('kikkert', Boolean(animal) && at.speed < 9.6 && !missions.active);
    story.update(dt, { speed: at.speed, animal, free: calm });
    hud.setGoal(current.short);
    hud.setNeedle(known ? -angleTo(view.heading, way) : null, known ? distance(at, target) : null);
    tagged -= dt;
    if (tagged <= 0) {
      tagged = 0.25;
      tags.measure();
    }
    tags.update(animal);
    pushed -= dt;
    if (at.aground <= (missions.active ? AGROUND.mission : AGROUND.free)) return;
    at.aground = 0;
    at.speed = -4;
    if (pushed <= 0) radio.say(STUCK.ashore, { urgent: true });
    pushed = 25;
  };

  const step = dt => {
    const current = goal.current(at),
      target = targetOf(current),
      way = target.x === null ? 0 : bearing(at, target),
      free = !voyage.busy && !docking.busy,
      input = controls.read(dt);
    docking.update(dt);
    shorecraft.swing(dt);
    film?.update(dt);
    roller.update(dt);
    ocean.update(dt, input, { goal: angleTo(at.heading, way) });
    const { time } = ocean;
    borders.keepInside(dt);
    weather.update(dt, time);
    beam.update(dt, way, voyage.night);
    crew.update(dt, time);
    gull.update(dt, time);
    traffic.update(dt, time);
    stall.update(dt, time);
    wildlife.update(dt, time, free && !missions.active && at.z < -118 && weather.mist < 0.1);
    drift.update(dt, time);
    lamp.update(voyage.night);
    friend.update(dt, time);
    missions.update(dt, time);
    radio.update(dt);
    sound.loop('vand', Math.min(1, 0.12 + at.pace * 0.7));
    sound.loop('havn', Math.max(0, 1 - distance(at, places.get('havn')) / 90) * 0.6);
    if (free) atHelm(dt, current, target, way);
  };

  Object.assign(voyage, {
    applyState,
    step,
    spotOf: targetOf,
    start: () => ocean.stage.start(step),
    stop() {
      ocean.stage.stop();
      sound.hush();
    },
    setNight(on) {
      voyage.night = on;
      ocean.setNight(on);
      wildlife.setNight(on);
    },
    setCalm: on => ocean.setCalm(on || still),
    scene(on) {
      voyage.busy = on;
      steering.setLive(!on);
      if (!on) return;
      pilot.stop();
      if (glasses.on) glasses.close();
      hud.ask(null);
      hud.setTags([]);
    },
    hold: () => voyage.scene(true),
    leave() {
      if (shorecraft.swinging) return false;
      voyage.stop();
      voyage.out = false;
      missions.quit();
      docking.stop();
      roller.stop();
      reward.close();
      controls.takeOver();
      voyage.helm = null;
      voyage.offer = null;
      view.setShot(null);
      voyage.scene(true);
      return true;
    },
    ready: () => voyage.scene(false),
    async finish(id, { perfect = false, helped = false, cheese: extra = 0 } = {}) {
      const { first, cheese, hat } = state.finishMission(id, { perfect, helped }),
        gain = first ? cheese + extra : 0;
      if (first && extra) addCheese(extra, 'hav');
      tries.clear(id);
      applyState();
      help.event();
      director.calm();
      if (hat) crew.wear(hat);
      crew.cheer();
      const shown = reward.show(id, { cheese: gain, hat, perfect });
      if (first) pickups.cheer(gain);
      await shown;
      if (!first || !voyage.out) return;
      if (DONE[id]) radio.tell(DONE[id], { who: id === 'hvede' ? 'skorpe' : 'kaptajn' });
      if (SIXES.includes(id)) radio.say(SIX_LINES[state.sixes().length - 1]);
    },
    beginTrip({ freight }) {
      const today = dayKey();
      voyage.out = true;
      drift.scatter();
      drift.layBottles(sixes.visits);
      voyage.freight = null;
      if (freight || state.freightStep(today) === 'om-bord') {
        const { id, x, z, name } = freightFor(today);
        voyage.freight = {
          ...{ id: 'fragt', to: id, x, z },
          short: GOALS.freight.short(name),
          how: GOALS.freight.how,
        };
      }
      goal.setTask(voyage.freight);
      motion.setLimit(1);
      crew.wear(wornHat());
      applyState();
      story.start();
    },
    goalNow: () => goal.current(at),
    courseTo(place) {
      const spot = places.get(place.to ?? place.id);
      if (spot && !place.to) goal.setCourse(spot);
      voyage.setCourse(spot ? { ...place, ...spot.dock } : place, () => goal.setCourse(null));
    },
    carryTo(place) {
      voyage.courseTo(place);
      voyage.carried = true;
      radio.say(KRAKEN.ride);
    },
    moorAt(id) {
      const { x, z, heading } = places.get(id).dock;
      motion.place(x, z, heading);
      view.snap(at);
      view.setSwing(0);
    },
    comeBack: then => shorecraft.comeBack(then),
    landed(id, result) {
      voyage.ready();
      if (!result) radio.say(LAND.locked, { urgent: true });
      else if (result.done) voyage.finish(id, result);
      else shorecraft.failed(id);
    },
    async readyFilm(host) {
      film ??= createFilm({ voyage, host, sound, still });
      await film.prepare(voyage.night);
    },
    cast: ({ first }) => film.play({ first }),
  });

  document.addEventListener('ost:skift', event => hud.setBank(event.detail.bank));
  document.addEventListener('hav:skift', event => {
    if (BOUGHT.includes(event.detail.what)) applyState();
  });
  voyage.setCalm(state.sea().calm);
  applyState();
  missions.preload();
  return voyage;
};
