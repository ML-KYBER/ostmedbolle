import { clamp } from '../../assets/js/core/numbers.js';
import { FILM } from '../game/lines.js';
import { bearing, distance, placeOf } from '../game/places.js';
import { createFilmChart } from '../hud/film-chart.js';
import { CAPTAIN, NAME_ENDS } from '../quay/set.js';
import { angleTo } from './motion.js';

const rampUp = (from, to, at) => {
  const share = clamp((at - from) / (to - from), 0, 1);
  return share * share * share * (share * (share * 6 - 15) + 10);
};

const LONG = {
  hello: 0.3,
  fold: 1.7,
  turn: [2.3, 5.4],
  pace: [1.6, 5.4],
  bend: [3.2, 7.2],
  end: 8.5,
};
const SHORT = {
  hello: 9,
  fold: 0.1,
  turn: [0.5, 2.3],
  pace: [0.1, 1.4],
  bend: [0.9, 2.6],
  end: 2.8,
};
const FOLD = 0.9;
const CLEAR = 8;
const OUT = { room: 17, aside: 0.12, latest: 3 };

export const createFilm = ({ voyage, host, sound, still }) => {
  const { ocean, paper } = voyage;
  const { view, at, motion, places } = ocean;
  const harbour = places.get('havn');
  let live = null;

  const words = (className, text) => {
    const node = document.createElement('p');
    node.className = className;
    node.textContent = text;
    host.append(node);
    return node;
  };

  const course = () => bearing({ x: -34, z: -22 }, placeOf(voyage.goalNow().id) ?? placeOf('fyr'));

  const finish = () => {
    paper.fold(0);
    ocean.setLull(false);
    voyage.helm = null;
    view.setSwing(1);
    view.setSideOn(null);
    host.replaceChildren();
    host.hidden = true;
    const { done } = live;
    live = null;
    done();
  };

  const jump = () => {
    if (!live || live.skipped) return;
    live.skipped = true;
    host.classList.add('sort');
    setTimeout(() => {
      host.classList.remove('sort');
      motion.place(-36, -24, course(), 5);
      view.setSwing(1);
      view.snap(at);
      finish();
    }, 260);
  };

  /** He takes over when the harbour lies behind him and the camera is back behind the boat. */
  const outAtSea = () => {
    const { age, plan } = live;
    if (age > plan.end + OUT.latest) return true;
    const aside = Math.abs(angleTo(at.heading, view.heading));
    return age > plan.end && aside < OUT.aside && distance(harbour.dock, at) > OUT.room;
  };

  const helm = () => {
    if (live.skipped) return { throttle: 0, wheel: 0, aim: null };
    const { age, plan, from, to } = live;
    const share = rampUp(...plan.pace, age);
    return {
      throttle: 0.78 * share,
      wheel: 0,
      aim: share > 0.02 ? from + (to - from) * rampUp(...plan.bend, age) : null,
    };
  };

  const openingWords = () => {
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'knap lys film-spring';
    skip.textContent = FILM.skip;
    skip.addEventListener('click', jump);
    host.append(skip);
    live.hello = words('film-hej', FILM.go);
    live.title = words('film-titel', FILM.title);
  };

  /** The captain's words stand over his mouth, also in a harbour that was drawn anew. */
  const putHello = () => {
    const { hello } = live;
    const { x, top, scale, width } = paper.frame;
    const mouth = CAPTAIN.x + CAPTAIN.width * 0.42;
    const wide = hello.offsetWidth;
    const across = spot => (spot - x + width / 2) * scale;
    const edge = Math.max(across(NAME_ENDS) + CLEAR, across(mouth) - wide * 0.6);
    hello.style.left = `${Math.max(12, Math.min(innerWidth - wide - 12, edge)).toFixed(1)}px`;
    hello.style.top = `${((CAPTAIN.y - 6 - top) * scale).toFixed(1)}px`;
    live.frame = paper.frame;
  };

  const playSounds = () => {
    const { age, plan, title } = live;
    if (live.said === 0 && age > plan.hello) {
      live.said = 1;
      sound.play('horn');
      sound.play('talk', { who: 'kaptajn' });
    }
    if (live.said < 2 && age > plan.pace[0]) {
      live.said = 2;
      sound.play('sail');
    }
    if (live.said < 3 && title && age > 4.2) {
      live.said = 3;
      sound.play('place-done');
    }
  };

  const showWords = () => {
    const { age, hello, title } = live;
    if (live.frame !== paper.frame) putHello();
    hello.style.opacity = String(rampUp(0.2, 0.45, age) * (1 - rampUp(1.7, 2, age)));
    title.style.opacity = (rampUp(4.2, 4.9, age) * (1 - rampUp(7.4, 8.1, age))).toFixed(3);
    const rise = rampUp(4.2, 5, age);
    title.style.transform = `translate(-50%, ${((1 - rise) * 26).toFixed(1)}px) rotate(-3deg) scale(${(0.86 + 0.14 * rise).toFixed(3)})`;
  };

  return {
    play({ first }) {
      return new Promise(resolve => {
        const plan = first ? LONG : SHORT;
        const chart = first ? createFilmChart(host, { sound, still }) : null;
        live = {
          plan,
          chart,
          done: resolve,
          age: 0,
          wait: chart ? chart.length : 0,
          from: harbour.dock.heading,
          to: course(),
          skipped: false,
          said: 0,
        };
        host.hidden = false;
        paper.fold(1);
        ocean.setLull(true, { atOnce: true });
        view.setSideOn(paper.shot);
        view.setSwing(0);
        voyage.helm = helm;
        if (first) openingWords();
        voyage.gull.jumpTo(at.x - 9, 9, at.z - 4);
        voyage.gull.perch();
      });
    },
    update(dt) {
      if (!live || live.skipped) return;
      if (paper.standing) paper.refit(voyage.night);
      if (live.wait > 0) {
        live.wait -= dt;
        live.chart.update(live.chart.length - live.wait);
        if (live.wait > 0) return;
        live.chart.remove();
        if (still) {
          jump();
          return;
        }
      }
      live.age += dt;
      const { age, plan } = live;
      playSounds();
      if (paper.standing) paper.fold(clamp(1 - (age - plan.fold) / FOLD, 0, 1));
      else ocean.setLull(false);
      view.setSwing(rampUp(...plan.turn, age));
      if (live.title) showWords();
      if (outAtSea()) finish();
    },
  };
};
