import { setupConsent } from '../assets/js/consent.js';
import { addCheese, cheeseBank } from '../assets/js/cheese-bank.js';
import { wornHat } from '../assets/js/hats.js';
import { setupSiteMenu } from '../assets/js/site-menu.js?v=2';
import { openBoard } from './cards/board.js';
import { openBook } from './cards/book.js';
import { openBottle } from './cards/bottle.js';
import { openChart } from './cards/chart.js';
import { openPostcard } from './cards/postcard.js';
import { openShop } from './cards/shop.js';
import { openWhatNow } from './cards/what-now.js';
import { symbolUse } from './game/art.js';
import {
  bottlesTaken,
  castOff,
  finishMission,
  freightStep,
  glimpse,
  isDone,
  saveRun,
  sea,
  setCalm,
  sixes,
} from './game/state.js';
import { dayKey } from './game/daily.js';
import { storyGoal } from './game/goal.js';
import { PAGE } from './game/lines.js';
import { isNight, setNight } from './game/night.js';
import { placeOf } from './game/places.js';
import { loadSixes } from './game/sixes.js';
import { createHud } from './hud/hud.js';
import { watchCards } from './hud/modal.js';
import { createRadio } from './hud/radio.js';
import { createQuay } from './quay/index.js';
import { createSeaSound } from './sound/index.js';
import { playAshore } from './hud/ashore.js';
import { sailWithoutDepth } from './hud/no-depth.js';

const byId = id => document.getElementById(id);
const flag = {
  take(key) {
    try {
      const value = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      return value !== null;
    } catch (error) {
      return false;
    }
  },
  set(key) {
    try {
      sessionStorage.setItem(key, '1');
    } catch (error) {
      return;
    }
  },
};

const rooms = { kaj: byId('kajen'), hav: byId('soen'), land: byId('land') },
  waiting = byId('venter'),
  gauge = byId('venter-maaler'),
  menu = document.querySelector('.sm'),
  still = matchMedia('(prefers-reduced-motion: reduce)').matches,
  hasDepth = () => {
    const probe = document.createElement('canvas').getContext('webgl2');
    probe?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(probe);
  };

const start = async () => {
  const sound = createSeaSound(),
    depth = hasDepth(),
    known = loadSixes();
  let where = 'kaj',
    voyage = null,
    loading = null,
    list = null,
    planned = null,
    lost = false,
    locked = 0;

  known.then(found => (list = found));

  const hud = createHud({ onAction: (name, detail) => act(name, detail) }),
    radio = createRadio({ sound, still });

  for (const button of document.querySelectorAll('[data-ikon]'))
    button.append(symbolUse('ting', button.dataset.ikon));

  const go = next => {
    where = next;
    document.body.dataset.sted = next;
    for (const [name, room] of Object.entries(rooms))
      room.hidden = name !== next && !(next === 'film' && name === 'hav');
    hud.setHome(next === 'kaj' ? PAGE.back : PAGE.toQuay);
  };

  const atSea = () => where === 'hav' || where === 'film';

  const load = () =>
    (loading ??= Promise.all([import('./sea/voyage.js'), known])
      .then(([{ createVoyage }, found]) =>
        createVoyage({
          canvas: byId('laerred'),
          hud,
          radio,
          sound,
          still,
          sixes: found,
          onCard: openByName,
          onLand: ashore,
          onHome: () => toQuay('hav'),
          onLost: () => {
            lost = true;
            if (atSea()) byId('tabt').hidden = false;
          },
          onBack: () => atSea() && location.reload(),
          onStep: share => (gauge.style.transform = `scaleX(${Math.max(0.04, share)})`),
        }),
      )
      .then(made => {
        voyage = made;
        voyage.setNight(isNight());
        return made.readyFilm(byId('filmen')).then(() => made);
      })
      .catch(error => {
        loading = null;
        throw error;
      }));

  const quay = createQuay({
    host: rooms.kaj,
    night: isNight(),
    still,
    sound,
    onOpen: name => openByName(name),
    onCastOff: () => {
      if (depth) load().catch(() => {});
    },
    onReady: () => setSail(),
    onLeave: () => {
      flag.set('bmo-fra-havet');
      location.href = '/';
    },
  });

  const fadeOut = room =>
    new Promise(resolve => {
      if (still) return resolve();
      room.hidden = false;
      requestAnimationFrame(() => {
        room.classList.add('toner');
        setTimeout(() => {
          room.classList.remove('toner');
          room.hidden = true;
          resolve();
        }, 420);
      });
    });

  const toQuay = (from, options) => {
    if (voyage && !voyage.leave()) return;
    radio.clear();
    go('kaj');
    quay.leave();
    quay.enter({ from, ...options });
    if (depth) fadeOut(rooms.hav);
  };

  const setSail = async () => {
    const to = planned;
    planned = null;
    if (!depth) {
      sailWithoutDepth({
        playLand,
        back: () => toQuay('hav', { silent: true }),
        onCard: openByName,
        to,
      });
      return;
    }
    if (lost) {
      location.reload();
      return;
    }
    const slow = setTimeout(() => (waiting.hidden = false), 260);
    try {
      await load();
    } catch (error) {
      byId('tabt').hidden = false;
      return;
    } finally {
      clearTimeout(slow);
      waiting.hidden = true;
    }
    const first = sea().trips === 0;
    castOff();
    voyage.setNight(isNight());
    await voyage.readyFilm(byId('filmen'));
    voyage.moorAt('havn');
    voyage.hold();
    const playing = voyage.cast({ first });
    go('film');
    voyage.start();
    await fadeOut(rooms.kaj);
    quay.leave();
    await playing;
    go('hav');
    voyage.beginTrip({ freight: freightStep(dayKey()) === 'om-bord' });
    voyage.ready();
    if (to) voyage.courseTo(to);
    byId('laerred').focus({ preventScroll: true });
    setTimeout(() => {
      import('./flat/index.js').then(flat => flat.preload()).catch(() => {});
    }, 2500);
  };

  const playLand = id => {
    quay.leave();
    go('land');
    return playAshore(id, {
      host: rooms.land,
      night: isNight(),
      still,
      hat: wornHat(),
      sixes: list,
      sound,
      easy: voyage?.tries.easy(id) ?? 0,
      onEvent: (name, detail) => {
        if (name === 'glimt') glimpse(detail);
      },
    }).then(result => {
      if (id === 'smoer' && result.done) saveRun(result.ms, result.ghost ?? '');
      return result;
    });
  };

  const keep = (id, result) => {
    if (finishMission(id, result).first && result.cheese) addCheese(result.cheese, 'hav');
  };

  const ashore = async id => {
    voyage.stop();
    const playing = playLand(id).catch(() => null);
    fadeOut(rooms.hav);
    const result = await playing;
    if (lost) {
      if (result?.done) keep(id, result);
      location.reload();
      return;
    }
    if (!result && ++locked > 1) byId('tabt').hidden = false;
    go('hav');
    voyage.moorAt(id);
    voyage.start();
    fadeOut(rooms.land);
    voyage.comeBack(() => voyage.landed(id, result));
  };

  const cards = {
    kort: () =>
      openChart({
        boat: where === 'hav' ? { ...voyage.at } : null,
        goal: where === 'hav' ? voyage.goalNow() : storyGoal(placeOf('havn')),
        canCarry: where === 'hav' && isDone('storm'),
        onCourse(place) {
          if (where === 'hav') voyage.courseTo(place);
          else if (place.id !== 'havn') {
            planned = place;
            quay.sail();
          }
        },
        onCarry: place => voyage.carryTo(place),
      }),
    tavle: () =>
      openBoard({
        day: dayKey(),
        sixes: sixes(),
        freight: freightStep(dayKey()),
        bottles: bottlesTaken(dayKey()).length,
        onBook: () => openBook(),
        onChart: () => cards.kort(),
      }),
    bog: latest => openBook({ latest }),
    butik: detail => openShop({ stall: Boolean(detail?.stall), sound }),
    flaske: visit => openBottle(visit),
    postkort: () => openPostcard({ hat: wornHat() }),
    maal: () =>
      openWhatNow({
        goal: voyage.goalNow(),
        calm: sea().calm,
        night: isNight(),
        onNight: setNight,
        onCourse: goal => voyage.courseTo(goal),
        onCalm: on => {
          setCalm(on);
          voyage.setCalm(on);
        },
      }),
  };
  const openByName = (name, detail) => cards[name]?.(detail);

  const act = (name, detail) => {
    if (name === 'lyd') hud.setSound(sound.setOn(!sound.on));
    else if (name === 'hjem') {
      if (where === 'kaj') {
        flag.set('bmo-fra-havet');
        location.href = '/';
      } else if (where === 'hav') toQuay('hav');
    } else if (where === 'hav' && voyage) voyage.act(name, detail);
    else openByName(name, detail);
  };

  watchCards(open => {
    if (where !== 'hav' || !voyage) return;
    if (open) voyage.stop();
    else voyage.start();
  });

  let tabbed = false;
  document.addEventListener('keydown', event => (tabbed = event.key === 'Tab'), true);
  byId('laerred').addEventListener('focus', ({ target }) =>
    target.classList.toggle('uden-ring', !tabbed),
  );

  document.addEventListener('ost:skift', event => hud.setBank(event.detail.bank));
  document.addEventListener('hav:skift', () => hud.setSixes(sixes()));
  document.addEventListener('visibilitychange', () => {
    if (where !== 'hav' || !voyage || document.documentElement.classList.contains('blad-aaben'))
      return;
    if (document.hidden) voyage.stop();
    else voyage.start();
  });
  new MutationObserver(() => {
    const night = isNight();
    menu.classList.toggle('sm-nat', night);
    quay.setNight(night);
    voyage?.setNight(night);
    if (where === 'hav') voyage.ocean.stage.draw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  menu.classList.toggle('sm-nat', isNight());
  hud.setSound(sound.on);
  hud.setBank(cheeseBank());
  hud.setSixes(sixes());
  go('kaj');
  flag.take('bmo-til-havet');
  quay.enter({ from: 'by' });

  if (['127.0.0.1', 'localhost'].includes(location.hostname))
    window.havet = { quay, hud, radio, load, setSail, go, voyage: () => voyage };

  if (depth)
    setTimeout(() => {
      const begin = () => load().catch(() => {});
      if ('requestIdleCallback' in window) requestIdleCallback(begin, { timeout: 1500 });
      else begin();
    }, 900);
};

setupConsent();
setupSiteMenu();
byId('genindlaes').addEventListener('click', () => location.reload());
addEventListener('pageshow', event => event.persisted && location.reload());
start();
