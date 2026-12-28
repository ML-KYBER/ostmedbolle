import { smooth } from '../../assets/js/core/easing.js';
import { distance } from '../game/places.js';

const NEAR = 60;
const TURN = 2.1;
const FOLD = 0.9;
const REST = 0.12;

/**
 * The film of casting off, backwards. He lays the boat alongside, the camera swings out to the
 * side, and the drawn harbour folds up around him. Then the quay takes over, and it looks the same.
 */
export const createHomecoming = voyage => {
  const { ocean, docking, paper, sound, still } = voyage;
  const { at, view, places } = ocean;
  const harbour = places.get('havn');
  let live = null;
  let close = false;

  /** The last picture stays until the next trip, for the quay fades in over it. */
  const finish = () => {
    const { done } = live;
    live = null;
    done();
  };

  const makeReady = () => {
    const near = distance(harbour, at) < NEAR;
    if (near && !close && voyage.out) paper.prepare(voyage.night).catch(() => {});
    close = near;
  };

  return {
    async start(done) {
      voyage.hold();
      if (still) {
        done();
        return;
      }
      voyage.onFilm();
      ocean.setLull(true);
      const next = { age: 0, turned: view.swing, folded: 0, set: false, done };
      const seconds = docking.into(harbour, () => sound.play('bump'));
      next.turn = Math.max(TURN, seconds);
      sound.play('rope');
      live = next;
      try {
        await paper.prepare(voyage.night);
        view.setSideOn(paper.shot, harbour.dock);
        next.set = true;
      } catch {
        if (live) finish();
      }
    },
    update(dt) {
      if (!live) {
        makeReady();
        return;
      }
      live.age += dt;
      const share = Math.min(1, live.age / live.turn);
      view.setSwing(live.turned * (1 - smooth(share)));
      if (!live.set) return;
      paper.refit(voyage.night);
      if (share < 1) return;
      if (!live.folded) voyage.gull.leave(-harbour.dock.heading);
      live.folded += dt;
      paper.fold(Math.min(1, live.folded / FOLD));
      if (live.folded > FOLD + REST) finish();
    },
  };
};
