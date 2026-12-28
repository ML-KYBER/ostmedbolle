import { addCheese } from '../assets/js/cheese/bank.js';
import { wornHat } from '../assets/js/kiosk/hats.js';
import { byId } from '../assets/js/core/elements.js';
import { dayKey } from './game/daily.js';
import { PAGE } from './game/lines.js';
import { isNight } from './game/night.js';
import { castOff, finishMission, freightStep, glimpse, saveRun, sea } from './game/state.js';
import { playAshore } from './hud/ashore.js';
import { sailWithoutDepth } from './hud/no-depth.js';
import { fadeOut, rooms, showRoom } from './rooms.js';

const waiting = byId('venter');
const gauge = byId('venter-maaler');
const canvas = byId('laerred');
const film = byId('filmen');
const outage = byId('tabt');

export const createTrips = app => {
  const { hud, radio, sound, still } = app;
  let loading = null;
  let locked = 0;

  const go = next => {
    app.where = next;
    showRoom(next);
    hud.setHome(next === 'kaj' ? PAGE.back : PAGE.toQuay);
  };

  const atSea = () => app.where === 'hav' || app.where === 'film';

  const load = () =>
    (loading ??= Promise.all([import('./sea/voyage.js'), app.known])
      .then(([{ createVoyage }, found]) =>
        createVoyage({
          canvas,
          hud,
          radio,
          sound,
          still,
          sixes: found,
          onCard: app.openCard,
          onLand: ashore,
          onHome: () => toQuay('hav'),
          onFilm: () => go('film'),
          onLost: () => {
            app.lost = true;
            if (atSea()) outage.hidden = false;
          },
          onBack: () => atSea() && location.reload(),
          onStep: share => (gauge.style.transform = `scaleX(${Math.max(0.04, share)})`),
        }),
      )
      .then(made => {
        app.voyage = made;
        made.setNight(isNight());
        return made.readyFilm(film).then(() => made);
      })
      .catch(error => {
        loading = null;
        throw error;
      }));

  const toQuay = (from, options) => {
    if (app.voyage && !app.voyage.leave()) return;
    radio.clear();
    go('kaj');
    app.quay.leave();
    app.quay.enter({ from, ...options });
    if (app.depth) fadeOut(rooms.hav, still);
  };

  const setSail = async () => {
    const to = app.planned;
    app.planned = null;
    if (!app.depth) {
      const back = () => toQuay('hav', { silent: true });
      sailWithoutDepth({ playLand, back, onCard: app.openCard, to });
      return;
    }
    if (app.lost) {
      location.reload();
      return;
    }
    const slow = setTimeout(() => (waiting.hidden = false), 260);
    try {
      await load();
    } catch {
      outage.hidden = false;
      return;
    } finally {
      clearTimeout(slow);
      waiting.hidden = true;
    }
    const { voyage } = app;
    const first = sea().trips === 0;
    castOff();
    voyage.setNight(isNight());
    await voyage.readyFilm(film);
    voyage.moorAt('havn');
    voyage.hold();
    const playing = voyage.cast({ first });
    go('film');
    voyage.start();
    await fadeOut(rooms.kaj, still);
    app.quay.leave();
    await playing;
    go('hav');
    voyage.beginTrip({ freight: freightStep(dayKey()) === 'om-bord' });
    voyage.ready();
    if (to) voyage.courseTo(to);
    canvas.focus({ preventScroll: true });
    setTimeout(() => {
      import('./flat/index.js').then(flat => flat.preload()).catch(() => {});
    }, 2500);
  };

  const playLand = id => {
    app.quay.leave();
    go('land');
    return playAshore(id, {
      host: rooms.land,
      night: isNight(),
      still,
      hat: wornHat(),
      sixes: app.sixes,
      sound,
      easy: app.voyage?.tries.easy(id) ?? 0,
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
    const { voyage } = app;
    voyage.stop();
    const playing = playLand(id).catch(() => null);
    fadeOut(rooms.hav, still);
    const result = await playing;
    if (app.lost) {
      if (result?.done) keep(id, result);
      location.reload();
      return;
    }
    if (!result && ++locked > 1) outage.hidden = false;
    go('hav');
    voyage.moorAt(id);
    voyage.start();
    fadeOut(rooms.land, still);
    voyage.comeBack(() => voyage.landed(id, result));
  };

  return { go, load, toQuay, setSail };
};
