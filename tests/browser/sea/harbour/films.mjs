import { check } from '../common.mjs';
import { STOPS, restsAt } from '../quay/place.mjs';

/** Where trips home begin: x, z, heading and speed. The quay lies along z = 0, with the sea north of it. */
const SPOTS = [
  ['from straight ahead', [-11.6, -15, Math.PI, 3]],
  ['from along the quay', [0, -12, Math.PI / 2, 2]],
  ['from beside the houses', [-22, -9, -Math.PI / 2, 2]],
  ['with the bow to the sea', [3, -9, 0.4, 1]],
];

export const houseOnQuay = page =>
  page.locator('.t-baadhus').evaluate(node => {
    const { left, top, right, bottom } = node.getBoundingClientRect();
    return [left, top, right, bottom];
  });

/** Casts off as a visitor does, and gives the boathouse's place in the quay's last picture. */
export const goAboard = async page => {
  await page.keyboard.press('End');
  await restsAt(page, STOPS.boat);
  await page.evaluate(() => {
    const house = document.querySelector('.t-baadhus');
    window.havet.voyage().start = () => {};
    const note = () => {
      const { left, top, right, bottom } = house.getBoundingClientRect();
      if (right > left) window.lastHouse = [left, top, right, bottom];
      if (document.body.dataset.sted !== 'hav') requestAnimationFrame(note);
    };
    note();
  });
  await page.keyboard.press('Enter');
  await page.waitForSelector('body[data-sted="film"]');
  await page.waitForFunction(() => !document.querySelector('.t-baadhus').offsetParent);
  return page.evaluate(() => window.lastHouse);
};

/** Something of the quay among the cards at sea, as the camera there sees it. */
export const cardAtSea = (page, name) =>
  page.evaluate(id => {
    const { scene, camera } = window.havet.voyage().ocean;
    const card = scene.getObjectByName(id);
    const { width, height } = card.geometry.parameters;
    const corner = (x, y) => {
      const spot = card.localToWorld(camera.position.clone().set(x, y, 0)).project(camera);
      return [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
    };
    return [...corner(-width / 2, height), ...corner(width / 2, 0)];
  }, name);

export const samePlace = (name, [quay, sea]) => {
  const off = Math.max(...quay.map((edge, i) => Math.abs(edge - sea[i])));
  check(`${name}: the drawn harbour lies exactly on the quay`, off < 3, `${off.toFixed(1)} px`);
};

/** Runs a film one frame at a time and says what was seen in each, until the page shows `where`. */
export const watch = (page, where, frames = 1500) =>
  page.evaluate(
    async ([ending, most]) => {
      const voyage = window.havet.voyage();
      const { at, camera, places, scene, shore, view, water } = voyage.ocean;
      const { x, z, heading } = places.get('havn').dock;
      const skyFills = () => {
        const sky = scene.getObjectByName('luft');
        if (!voyage.paper.standing || !sky.visible) return true;
        const { width, height } = sky.geometry.parameters;
        const [left, right] = [-1, 1].map(side =>
          sky
            .localToWorld(camera.position.clone().set((side * width) / 2, height, 0))
            .project(camera),
        );
        return left.x < -1 && right.x > 1 && Math.min(left.y, right.y) > 1;
      };
      const seen = [];
      for (let i = 0; i < most && document.body.dataset.sted !== ending; i++) {
        voyage.step(1 / 60);
        seen.push({
          swing: view.swing,
          behind: Math.abs(Math.sin((view.heading - at.heading) / 2)),
          swell: water.swell,
          sky: skyFills(),
          off: Math.hypot(at.x - x, at.z - z),
          turned: Math.abs(Math.sin((at.heading - heading) / 2)),
          paper: voyage.paper.standing,
          model: places.get('havn').model.group.scale.y,
          depth: shore.at(camera.position.x, camera.position.z),
        });
        if (i % 4 === 0) await new Promise(resolve => setTimeout(resolve));
      }
      return seen;
    },
    [where, frames],
  );

const overWater = (name, seen) => {
  const least = Math.min(...seen.map(({ depth }) => depth));
  check(`${name}: the camera stays over the water`, least > 1, least);
};

/** He gets the boat out at sea, with the camera behind it, and nothing asks him to turn back. */
const atTheHelm = async (name, { off, behind }, { offered, sim, run }) => {
  check(`${name}: he takes over out at sea`, off > 16, `${off} m from the quay`);
  check(`${name}: with the camera behind the boat`, behind < 0.08, behind);
  check(`${name}: and is not asked home again`, !(await offered('hjem', 3)));
  await sim(3);
  const swell = await run('o.water.swell');
  check(`${name}: the waves are as high as ever`, swell > 0.9, swell);
};

export const castOff = async (page, name, tools) => {
  await page.evaluate(() => window.havet.load().then(() => 1));
  const quay = await goAboard(page);
  await page.evaluate(() => {
    const voyage = window.havet.voyage();
    voyage.ocean.view.update(0, voyage.at);
  });
  samePlace(name, [quay, await cardAtSea(page, 'baadhus')]);
  const seen = await watch(page, 'hav');
  const before = seen.filter(({ swing }) => swing < 0.02);
  const drift = Math.max(...before.map(({ off }) => off));
  check(`${name}: nothing pushes the boat from its place`, drift < 0.3, drift);
  const turned = seen.filter(({ swing }) => swing > 0.3);
  check(
    `${name}: the sea's own harbour stands before the camera turns`,
    turned.length > 30 && turned.every(({ paper, model }) => !paper && model === 1),
    turned.filter(({ paper }) => paper).length,
  );
  const seams = seen.filter(({ sky }) => !sky).length;
  check(`${name}: the drawn sky fills the picture until it is gone`, !seams, `${seams} frames`);
  overWater(name, seen);
  await atTheHelm(name, seen.at(-1), tools);
};

/** Notes where he is on the screen in every frame, while the sea fades out over the quay. */
const noteLanding = page =>
  page.evaluate(() => {
    const [sea, hero] = [document.querySelector('#soen'), document.querySelector('.kaj-helt')];
    window.seat = [];
    const note = () => {
      const landed = document.body.dataset.sted === 'kaj';
      if (landed && sea.hidden) return;
      if (landed) window.seat.push(hero.getBoundingClientRect().left);
      requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
  });

export const comeHome = async (page, name, { put, pick, cast }) => {
  await cast();
  for (const [from, spot] of SPOTS) {
    const label = `${name} ${from}`;
    if (await page.evaluate(() => document.body.dataset.sted === 'kaj')) await cast();
    await put(...spot);
    check(`${label}: is offered`, await pick('hjem'));
    await noteLanding(page);
    const seen = await watch(page, 'kaj');
    samePlace(label, [await houseOnQuay(page), await cardAtSea(page, 'baadhus')]);
    const there = seen.filter(({ swing }) => swing === 0);
    const [off, turned] = ['off', 'turned'].map(key => Math.max(...there.map(one => one[key])));
    check(
      `${label}: the boat lies still at its berth`,
      there.length > 30 && off < 0.05 && turned < 0.02,
      `${there.length} frames, ${off} m`,
    );
    overWater(label, seen);
    const { swell } = seen.at(-1);
    check(`${label}: in water as still as at the quay`, swell < 0.4, swell);
    check(`${label}: he goes ashore to the captain`, await restsAt(page, STOPS.captain));
    const seat = await page.evaluate(() => window.seat);
    check(
      `${label}: and sits in the boat until the picture has changed`,
      seat.length > 10 && Math.max(...seat) - Math.min(...seat) < 2,
      `${seat.length} frames, ${seat[0]} to ${seat.at(-1)}`,
    );
  }
};
