import { check } from '../common.mjs';

/** Lies close to every place with the bow outward, which leaves the camera no room behind the boat. */
const lieEverywhere = page =>
  page.evaluate(async () => {
    const { Raycaster, Vector2, Vector3 } = await import('/assets/three/three.module.min.js');
    const { motion, view, camera, scene, shore, places, at } = window.havet.voyage().ocean;
    const ray = new Raycaster();
    const seen = [];
    const drawn = node => !node || (node.visible && drawn(node.parent));
    const covers = (solids, far) => {
      ray.near = 0;
      ray.far = far;
      return ray.intersectObjects(solids, false).length > 0;
    };
    window.havet.voyage().stop();
    for (const [id, place] of places) {
      if (!place.model?.group) continue;
      const solids = [];
      place.model.group.traverse(node => node.isMesh && drawn(node) && solids.push(node));
      for (let turn = 0; turn < 6.2; turn += Math.PI / 8) {
        const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
        let far = 2;
        while (shore.at(place.x + dx * far, place.z + dz * far) < 2) far += 0.25;
        const [x, z] = [place.x + dx * far, place.z + dz * far];
        if (z > 20) continue;
        motion.place(x, z, Math.atan2(-dx, -dz), 0);
        view.snap(at);
        view.update(0, at);
        scene.updateMatrixWorld(true);
        const eye = camera.position;
        const toMast = new Vector3(x, 3, z).sub(eye);
        ray.set(eye, toMast.clone().normalize());
        const mast = !covers(solids, toMast.length() - 0.5);
        let hidden = 0;
        for (let i = 0; i < 48; i++) {
          ray.setFromCamera(new Vector2(((i % 8) + 0.5) / 4 - 1, (i >> 3) / 3 - 0.83), camera);
          hidden += covers(solids, toMast.length() - 1.4) / 48;
        }
        seen.push({ id, turn: turn.toFixed(1), mast, hidden, depth: shore.at(eye.x, eye.z) });
      }
      await new Promise(resolve => setTimeout(resolve));
    }
    return seen;
  });

/** Turns once round close to the shore, and sails past it, and notes how the camera goes round. */
const sailBy = (page, id) =>
  page.evaluate(place => {
    const { motion, view, camera, shore, places, at } = window.havet.voyage().ocean;
    const { x: midX, z: midZ } = places.get(place);
    const rimAt = (turn, room) => {
      let far = 2;
      while (shore.at(midX + Math.cos(turn) * far, midZ + Math.sin(turn) * far) < room) far += 0.05;
      return [midX + Math.cos(turn) * far, midZ + Math.sin(turn) * far];
    };
    const follow = (steps, spotAt) => {
      const seen = { fastest: 0, aside: 0, depth: 40 };
      let last = null;
      for (let i = 0; i < steps; i++) {
        motion.place(...spotAt(i), 0);
        if (!i) view.snap(at);
        view.update(1 / 60, at);
        const { x, z } = camera.position;
        const from = Math.atan2(x - at.x, z - at.z);
        const by = last === null ? 0 : Math.atan2(Math.sin(from - last), Math.cos(from - last));
        last = from;
        seen.fastest = Math.max(seen.fastest, Math.abs(by) * 60);
        seen.aside = Math.max(seen.aside, Math.abs(Math.sin((view.heading - at.heading) / 2)));
        seen.depth = Math.min(seen.depth, shore.at(x, z));
      }
      return seen;
    };
    const west = rimAt(Math.PI, 2.2);
    const round = follow(480, i => [...west, -Math.PI / 2 + (i / 480) * Math.PI * 2]);
    const past = follow(300, i => {
      const [here, ahead] = [-0.06, 0.06].map(by => rimAt(2.6 + i / 600 + by, 3));
      const heading = Math.atan2(here[0] - ahead[0], here[1] - ahead[1]);
      return [(here[0] + ahead[0]) / 2, (here[1] + ahead[1]) / 2, heading];
    });
    return { round, past };
  }, id);

export const clearOfLand = async page => {
  const seen = await lieEverywhere(page);
  const names = list =>
    list.map(
      ({ id, turn, hidden, depth }) => `${id} ${turn}: ${hidden.toFixed(2)}, ${depth.toFixed(1)}`,
    );
  const ashore = seen.filter(({ depth }) => depth < 1.5);
  const noMast = seen.filter(({ mast }) => !mast);
  const covered = seen.filter(({ hidden }) => hidden > 0.5);
  check(
    'close to land the camera is over the water',
    seen.length > 100 && !ashore.length,
    names(ashore),
  );
  check('and sees the boat', !noMast.length, names(noMast));
  check('with land in front of less than half the picture', !covered.length, names(covered));
  for (const id of ['ost', 'vrag']) {
    const { round, past } = await sailBy(page, id);
    check(
      `${id}: turning round by the shore, the camera is calm`,
      round.fastest < 2.8,
      round.fastest,
    );
    check(`${id}: and never crosses the land`, round.depth > 1, round.depth);
    check(`${id}: sailing past, it stays behind the boat`, past.aside < 0.25, past.aside);
  }
};

/** Goes ashore with the bow in all directions, and out again. How near to land does the camera come? */
const goAshore = (page, id) =>
  page.evaluate(async name => {
    const voyage = window.havet.voyage();
    const { motion, view, camera, shore, places, at } = voyage.ocean;
    const place = places.get(name);
    const { x, z } = place.into(place.dock);
    const seen = { landings: 0, ashore: 0, least: 40 };
    const button = () => document.querySelector('#tilbud:not([hidden]) [data-valg="land"]');
    const until = async (isDone, note) => {
      for (let i = 0; i < 400 && !isDone(); i++) {
        voyage.step(1 / 60);
        if (i % 60 === 0) await new Promise(resolve => setTimeout(resolve));
        if (!note) continue;
        const depth = shore.at(camera.position.x, camera.position.z);
        seen.least = Math.min(seen.least, depth);
        seen.ashore += depth < 1 ? 1 : 0;
      }
    };
    voyage.stop();
    for (let turn = 0; turn < 12; turn++) {
      const spot = place.out({ x: x + 2, z: z + 7 });
      let there = false;
      let out = false;
      voyage.onLand = () => (there = true);
      motion.place(spot.x, spot.z, (turn * Math.PI) / 6, 0);
      view.setSwing(1);
      view.snap(at);
      voyage.ready();
      await until(button);
      button()?.click();
      await until(() => there, true);
      seen.landings += there ? 1 : 0;
      voyage.moorAt(name);
      voyage.comeBack(() => (out = true));
      await until(() => out, true);
    }
    return seen;
  }, id);

export const landing = async page => {
  for (const id of ['fyr', 'ost', 'smoer']) {
    const { landings, ashore, least } = await goAshore(page, id);
    check(`${id}: every way in ends ashore`, landings === 12, landings);
    check(`${id}: and the camera goes round by the sea`, !ashore, `${ashore} frames, ${least} m`);
  }
};
