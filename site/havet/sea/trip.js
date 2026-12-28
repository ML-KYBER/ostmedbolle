import { addCheese, cheeseBank } from '../../assets/js/cheese/bank.js';
import { wornHat } from '../../assets/js/kiosk/hats.js';
import { dayKey, freightFor } from '../game/daily.js';
import { DONE, GOALS, KRAKEN, LAND, RADIO } from '../game/lines.js';
import { SIXES } from '../game/places.js';
import * as state from '../game/state.js';

const SIX_LINES = [RADIO.sixOne, RADIO.sixTwo, RADIO.sixThree];

export const createShowState = voyage => {
  const { ocean, places, drift, stall, weather, traffic, hud } = voyage;
  return () => {
    const { isDone, owns } = state;
    ocean.dress(state.sea().wear, { lantern: owns('lanterne'), net: owns('net') });
    drift.setNet(owns('net'));
    ocean.motion.setButtered(isDone('smoer'));
    SIXES.forEach((id, i) => ocean.boat.parts.six(i, isDone(id)));
    const { live } = places.get('havn');
    Object.assign(live, { built: state.built(), awake: isDone('ost'), open: isDone('fyr') });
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
};

const createFinish = voyage => {
  const { tries, help, director, crew, reward, radio } = voyage;
  return async (id, { perfect = false, helped = false, cheese: extra = 0 } = {}) => {
    const { first, cheese, hat } = state.finishMission(id, { perfect, helped });
    const gain = first ? cheese + extra : 0;
    if (first && extra) addCheese(extra, 'hav');
    tries.clear(id);
    voyage.applyState();
    help.event();
    director.calm();
    if (hat) crew.wear(hat);
    crew.cheer();
    const shown = reward.show(id, { cheese: gain, hat, perfect });
    if (first) voyage.cheer(gain);
    await shown;
    if (!first || !voyage.out) return;
    if (DONE[id]) radio.tell(DONE[id], { who: id === 'hvede' ? 'skorpe' : 'kaptajn' });
    if (SIXES.includes(id)) radio.say(SIX_LINES[state.sixes().length - 1]);
  };
};

const freightToday = () => {
  const { id, x, z, name } = freightFor(dayKey());
  return {
    id: 'fragt',
    to: id,
    x,
    z,
    short: GOALS.freight.short(name),
    how: GOALS.freight.how,
  };
};

export const createTrip = voyage => {
  const { at, places, goal, radio, hud, steering, glasses, pilot, docking } = voyage;
  const { roller, reward, missions, shorecraft, drift, crew, story, sixes } = voyage;
  const { motion, view } = voyage.ocean;
  const finish = createFinish(voyage);

  const scene = on => {
    voyage.busy = on;
    steering.setLive(!on);
    if (!on) return;
    pilot.stop();
    if (glasses.on) glasses.close();
    hud.ask(null);
    hud.setTags([]);
  };

  const courseTo = place => {
    const spot = places.get(place.to ?? place.id);
    if (spot && !place.to) goal.setCourse(spot);
    voyage.setCourse(spot ? { ...place, ...spot.dock } : place, () => goal.setCourse(null));
  };

  return {
    finish,
    scene,
    courseTo,
    hold: () => scene(true),
    ready: () => scene(false),
    goalNow: () => goal.current(at),
    beginTrip({ freight }) {
      voyage.out = true;
      drift.scatter();
      drift.layBottles(sixes.visits);
      voyage.freight = freight || state.freightStep(dayKey()) === 'om-bord' ? freightToday() : null;
      goal.setTask(voyage.freight);
      motion.setLimit(1);
      crew.wear(wornHat());
      voyage.applyState();
      story.start();
    },
    leave() {
      if (shorecraft.swinging) return false;
      voyage.stop();
      voyage.out = false;
      missions.quit();
      docking.stop();
      roller.stop();
      reward.close();
      voyage.takeOver();
      voyage.helm = null;
      voyage.offer = null;
      view.setShot(null);
      scene(true);
      return true;
    },
    carryTo(place) {
      courseTo(place);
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
      scene(false);
      if (!result) radio.say(LAND.locked, { urgent: true });
      else if (result.done) finish(id, result);
      else shorecraft.failed(id);
    },
  };
};
