import { FILM } from '../game/lines.js';
import { SEA, bearing, placeOf } from '../game/places.js';
import { createFilmChart } from '../hud/film-chart.js';
import { CAPTAIN, FRAME } from '../quay/set.js';
import { buildPaperSet } from './paper-set.js';

const ease = (from, to, at) => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

const LONG = { hello: 0.3, pull: 0.9, turn: [1.9, 5.1], pace: [1.4, 5.2], bend: [3, 7], end: 8.4 };
const SHORT = { hello: 9, pull: 0.2, turn: [0.35, 2.5], pace: [0.2, 2.4], bend: [0.9, 3], end: 3 };

export const createFilm = ({ voyage, host, sound, still }) => {
  const { ocean } = voyage,
    { view, at, motion, places } = ocean,
    harbour = places.get('havn');
  let set = null,
    ready = null,
    live = null;

  const aspect = () => innerWidth / innerHeight,
    tall = () => aspect() < 0.8;

  const words = (className, text) => {
    const node = document.createElement('p');
    node.className = className;
    node.textContent = text;
    host.append(node);
    return node;
  };

  const prepare = night => {
    if (set && set.night === night && set.tall === tall() && !set.stale) return ready;
    set?.dispose();
    set = null;
    ready = buildPaperSet({ night, tall: tall() }).then(made => {
      set = made;
      const { x, z, heading } = harbour.dock;
      made.group.position.set(x, 0, z);
      made.group.rotation.y = heading;
      made.group.visible = false;
      ocean.scene.add(made.group);
      return made;
    });
    return ready;
  };

  const stage = on => {
    if (set) set.group.visible = on;
    harbour.model.group.visible = !on;
    ocean.water.uniforms.uSea.value.w = on ? 600 : SEA.south;
  };

  const course = () => bearing({ x: -34, z: -22 }, placeOf(voyage.goalNow().id) ?? placeOf('fyr'));

  const finish = () => {
    stage(false);
    set.stale = true;
    voyage.helm = null;
    view.setSwing(1);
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

  const helm = () => {
    if (live.skipped) return { throttle: 0, wheel: 0, aim: null };
    const { age, plan, from, to } = live,
      share = ease(...plan.pace, age);
    return {
      throttle: 0.78 * share,
      wheel: 0,
      aim: share > 0.02 ? from + (to - from) * ease(...plan.bend, age) : null,
    };
  };

  return {
    prepare,
    get playing() {
      return live !== null;
    },
    play({ first }) {
      return new Promise(resolve => {
        const plan = first ? LONG : SHORT,
          chart = first ? createFilmChart(host, { sound, still }) : null,
          skip = document.createElement('button');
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
        stage(true);
        set.pull(0);
        view.setSwing(0);
        voyage.helm = helm;
        if (first) {
          skip.type = 'button';
          skip.className = 'knap lys film-spring';
          skip.textContent = FILM.skip;
          skip.addEventListener('click', jump);
          host.append(skip);
          live.hello = words('film-hej', FILM.go);
          const frame = tall() ? FRAME.tall : FRAME.wide,
            head = CAPTAIN.x + CAPTAIN.width * 0.42,
            wide = live.hello.offsetWidth,
            edge = (0.5 + (head - frame.x) / (frame.height * aspect())) * innerWidth - wide * 0.6;
          live.hello.style.left = `${Math.max(12, Math.min(innerWidth - wide - 12, edge)).toFixed(1)}px`;
          live.hello.style.top = `${(((CAPTAIN.y - 6 - frame.middle) / frame.height + 0.5) * 100).toFixed(1)}%`;
          live.title = words('film-titel', FILM.title);
        }
        voyage.gull.jumpTo(at.x - 9, 9, at.z - 4);
        voyage.gull.perch();
      });
    },
    update(dt) {
      if (!live || live.skipped) return;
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
      const { age, plan, hello, title } = live;
      if (live.said === 0 && age > plan.hello) {
        live.said = 1;
        sound.play('horn');
        sound.play('tale', { who: 'kaptajn' });
      }
      if (live.said < 2 && age > plan.pace[0]) {
        live.said = 2;
        sound.play('sejl');
      }
      if (live.said < 3 && title && age > 4.2) {
        live.said = 3;
        sound.play('sted-klar');
      }
      set.pull(ease(plan.pull, plan.pull + 1.3, age));
      const swing = ease(...plan.turn, age);
      view.setSwing(swing);
      if (hello) hello.style.opacity = String(ease(0.2, 0.45, age) * (1 - ease(1.7, 2, age)));
      if (title) {
        const shown = ease(4.2, 4.9, age) * (1 - ease(7.4, 8.1, age));
        title.style.opacity = shown.toFixed(3);
        title.style.transform = `translate(-50%, ${((1 - ease(4.2, 5, age)) * 26).toFixed(1)}px) rotate(-3deg) scale(${(0.86 + 0.14 * ease(4.2, 5, age)).toFixed(3)})`;
      }
      if (swing > 0.985 && set.group.visible) stage(false);
      if (age > plan.end) finish();
    },
  };
};
