import {
  FACTS,
  GOODS,
  HATS_EARNED,
  MISSIONS,
  PLACES,
  PLAIN,
  REWARDS,
  SEA,
  SIXES,
  bank,
  box,
  check,
  daily,
  distance,
  finish,
  hats,
  load,
  same,
  state,
} from '../../support/sea/in-node.mjs';
import { broken, goals } from './goals-and-saves.mjs';

const prices = group =>
  GOODS.filter(good => good.group === group).reduce((sum, good) => sum + good.price, 0);

const numbers = () => {
  const missions = {
    fyr: 15,
    sael: 15,
    ost: 20,
    smoer: 20,
    hvede: 20,
    vrag: 30,
    storm: 30,
    seks: 66,
  };
  for (const [id, cheese] of Object.entries(missions))
    same(`plan: mission ${id}`, REWARDS.mission[id], cheese);
  same(
    'plan: missions 216 in all',
    MISSIONS.reduce((sum, id) => sum + REWARDS.mission[id], 0),
    216,
  );
  const { slice, wheel, place, animal, book, bottle, freight } = REWARDS;
  same('plan: slice, wheel, place', [slice, wheel, place], [1, 5, 5]);
  same('plan: animal, book, bottle, freight', [animal, book, bottle, freight], [3, 40, 2, 10]);
  same('plan: 8 places to find', PLACES.length - 2, 8);
  same('plan: 14 animals', Object.keys(FACTS).length, 14);
  same('plan: boat shelf 840', prices('baad'), 840);
  same('plan: harbour shelf 355', prices('havn'), 355);
  same(
    'plan: town hats 1080',
    hats.HATS.reduce((sum, hat) => sum + hat.price, 0),
    1080,
  );
  same('plan: 17 things in the shop', GOODS.length, 17);
  same('plan: three sixes', SIXES, ['ost', 'smoer', 'hvede']);
  same('plan: sea hats', HATS_EARNED, {
    fyr: 'sydvest',
    vrag: 'dykker',
    storm: 'kaptajn',
    seks: 'maage',
  });
  check(
    'every good has a price above 0',
    GOODS.every(good => Number.isInteger(good.price) && good.price > 0),
  );
  check('good ids are unique', new Set(GOODS.map(good => good.id)).size === GOODS.length);
  check(
    'the first mission pays for the cheapest thing',
    Math.min(...GOODS.map(good => good.price)) <= REWARDS.mission.fyr,
  );
};

const rewards = () => {
  load();
  let total = 0;
  for (const id of MISSIONS) {
    const first = state.finishMission(id, { perfect: false, helped: true });
    total += first.cheese;
    same(`${id}: first time pays`, [first.first, first.cheese], [true, REWARDS.mission[id]]);
    same(`${id}: hat`, first.hat, HATS_EARNED[id] ?? null);
    const before = bank.cheeseBank();
    const again = state.finishMission(id, { perfect: true, helped: false });
    same(
      `${id}: second time pays nothing`,
      [again.first, again.cheese, again.hat],
      [false, 0, null],
    );
    same(`${id}: bank unchanged`, bank.cheeseBank(), before);
    const { perfect, helped, day } = state.sea().done[id];
    same(`${id}: well done can be won later`, [perfect, helped], [true, false]);
    same(`${id}: carries the day it was first done`, day, daily.dayKey());
    state.finishMission(id, { perfect: false });
    check(`${id}: well done is kept`, state.sea().done[id].perfect);
  }
  same('Ostøen marks the day of the street cheese', box.get('bmo-by-ost-dag'), daily.dayKey());
  same('missions paid 216', [total, bank.cheeseBank()], [216, 216]);
  same('unknown mission pays nothing', state.finishMission('havn').cheese, 0);
  same('the four hats earned', hats.earnedHats(), ['sydvest', 'dykker', 'kaptajn', 'maage']);
  check('a sea hat can not be bought', !hats.buyHat('sydvest'));
  check('an earned hat can be worn', hats.wearHat('dykker') && hats.wornHat() === 'dykker');
  check('an earned hat comes only once', !hats.earnHat('dykker'));
  same('all sixes', state.sixes(), SIXES);

  const fresh = load();
  const found = PLACES.reduce((sum, place) => sum + fresh.findPlace(place.id), 0);
  same('8 places pay 5 each, once', found, 40);
  same('a found place pays nothing again', fresh.findPlace('ost'), 0);
  same('an unknown place pays nothing', fresh.findPlace('atlantis'), 0);
  const animals = Object.keys(FACTS).reduce((sum, id) => sum + fresh.logAnimal(id), 0);
  same('the whole logbook', animals, 14 * 3 + 40);
  same('an animal pays once', fresh.logAnimal('marsvin'), 0);
  same('an unknown animal pays nothing', fresh.logAnimal('enhjoerning'), 0);
  const before = bank.cheeseBank();
  fresh.takeSlice(false);
  fresh.takeSlice(true);
  same('slice and wheel', bank.cheeseBank() - before, 6);
  check('a time is kept', fresh.saveRun(50000, 'abc'));
  check('a slower time is not', !fresh.saveRun(60000, 'def'));
};

const shop = () => {
  const poor = load(undefined, 9);
  check('too little cheese buys nothing', !poor.buyGood('vimpel-stribet'));
  same('bank kept', bank.cheeseBank(), 9);
  check('unknown good', !poor.buyGood('guld'));
  check('wearing what one does not own', !poor.wearGood('vimpel-stribet'));
  same('next good is the cheapest', poor.nextGood().id, 'vimpel-stribet');

  const all = prices('baad') + prices('havn');
  load(undefined, all);
  for (const good of GOODS) {
    const before = bank.cheeseBank();
    check(`${good.id}: can be bought`, state.buyGood(good.id));
    same(`${good.id}: price taken`, before - bank.cheeseBank(), good.price);
    const after = bank.cheeseBank();
    check(`${good.id}: not twice`, !state.buyGood(good.id) && bank.cheeseBank() === after);
    if (good.wears) same(`${good.id}: worn at once`, state.sea().wear[good.kind], good.wears);
  }
  same('nothing left, nothing negative', [bank.cheeseBank(), state.nextGood()], [0, null]);
  same('the harbour has all five things', [...state.built()].sort(), [
    'baenk',
    'flag',
    'lygter',
    'ostebod',
    'statue',
  ]);
  state.wearGood('skrog-croissant');
  same('taking off gives the plain hull', state.sea().wear.hull, PLAIN.hull);
  check('spending more than one has', !bank.spendCheese(1) && bank.cheeseBank() === 0);
  for (const bad of [-5, 1.5, NaN, '10']) bank.addCheese(bad);
  same('odd amounts add nothing', bank.cheeseBank(), 0);
};

const newDay = () => {
  load();
  const late = new Date(2026, 11, 31, 23, 59, 59);
  const early = new Date(2027, 0, 1, 0, 0, 1);
  const day = daily.dayKey(late);
  const next = daily.dayKey(early);
  same('day key', [day, next], ['2026-12-31', '2027-01-01']);
  same('nothing to deliver before loading', state.deliverFreight(day), 0);
  state.loadFreight(day);
  same('freight pays 10', state.deliverFreight(day), 10);
  same('freight pays once a day', state.deliverFreight(day), 0);
  same('after midnight the freight is new', state.freightStep(next), '');
  state.loadFreight(day);
  state.loadFreight(next);
  same('yesterdays load does not count today', state.deliverFreight(day), 0);
  same('tomorrow pays again', state.deliverFreight(next), 10);
  for (let i = 0; i < daily.BOTTLES; i++) same(`bottle ${i} pays 2`, state.takeBottle(day, i), 2);
  same('a bottle pays once', state.takeBottle(day, 0), 0);
  same('five taken today', state.bottlesTaken(day).length, 5);
  same('after midnight the bottles are new', state.bottlesTaken(next), []);
  same('and pay again', state.takeBottle(next, 0), 2);

  const visits = Array.from({ length: 30 }, (_, i) => ({ navn: `Sted ${i}` }));
  let spots = 0;
  let onLand = 0;
  let outside = 0;
  let close = 0;
  let twins = 0;
  let home = 0;
  let unstable = 0;
  const seen = new Set();
  const targets = new Set();
  for (let i = 0; i < 730; i++) {
    const key = daily.dayKey(new Date(2027, 0, 1 + i, 12));
    const list = daily.bottlesFor(key, visits);
    const to = daily.freightFor(key);
    if (JSON.stringify(list) !== JSON.stringify(daily.bottlesFor(key, visits))) unstable++;
    if (to.id !== daily.freightFor(key).id) unstable++;
    if (to.id === 'havn') home++;
    targets.add(to.id);
    seen.add(JSON.stringify(list.map(spot => [spot.x, spot.z])));
    spots += list.length;
    if (new Set(list.map(spot => spot.visit.navn)).size !== list.length) twins++;
    for (const spot of list) {
      if (PLACES.some(place => distance(place, spot) < place.shore + 6)) onLand++;
      if (spot.x < SEA.west || spot.x > SEA.east || spot.z < SEA.north || spot.z > SEA.south)
        outside++;
      if (list.some(other => other !== spot && distance(other, spot) < 40)) close++;
    }
  }
  same('same day, same freight and bottles', unstable, 0);
  same('five bottles every day for two years', spots, 730 * 5);
  same(
    'no bottle on land, outside the sea or on top of another',
    [onLand, outside, close],
    [0, 0, 0],
  );
  same('no visit in two bottles the same day', twins, 0);
  check('the spots change from day to day', seen.size > 720, seen.size);
  same('freight never goes to the harbour', home, 0);
  check('freight goes to several islands', targets.size === 5, [...targets].join());
  same('no visits, no bottles', daily.bottlesFor('2027-01-01', []), []);
};

numbers();
rewards();
shop();
newDay();
goals();
broken();
finish();
