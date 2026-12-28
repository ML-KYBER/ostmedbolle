import { check } from '../common.mjs';
import { STOPS, restsAt } from '../quay/place.mjs';

/** Where trips home begin: x, z, heading and speed. The quay lies along z = 0, with the sea north of it. */
const SPOTS = [
  ['from straight ahead', [-11.6, -15, Math.PI, 3]],
  ['from along the quay', [0, -12, Math.PI / 2, 2]],
  ['from beside the houses', [-22, -9, -Math.PI / 2, 2]],
  ['with the bow to the sea', [3, -9, 0.4, 1]],
];

const houseOnQuay = page =>
  page.locator('.t-baadhus').evaluate(node => {
    const { left, top, right, bottom } = node.getBoundingClientRect();
    return [left, top, right, bottom];
  });

/** Casts off as a visitor does, and gives the boathouse's place in the quay's last picture. */
const goAboard = async page => {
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

/** The same house among the cards at sea, as the camera there sees it. */
const houseAtSea = page =>
  page.evaluate(() => {
    const { scene, camera } = window.havet.voyage().ocean;
    const card = scene.getObjectByName('baadhus');
    const { width, height } = card.geometry.parameters;
    const corner = (x, y) => {
      const spot = card.localToWorld(camera.position.clone().set(x, y, 0)).project(camera);
      return [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight];
    };
    return [...corner(-width / 2, height), ...corner(width / 2, 0)];
  });

const samePlace = (name, [quay, sea]) => {
  const off = Math.max(...quay.map((edge, i) => Math.abs(edge - sea[i])));
  check(`${name}: the drawn harbour lies exactly on the quay`, off < 3, `${off.toFixed(1)} px`);
};

/** Runs a film one frame at a time and says what was seen in each, until the page shows `where`. */
const watch = (page, where) =>
  page.evaluate(async ending => {
    const voyage = window.havet.voyage();
    const { at, camera, places, shore } = voyage.ocean;
    const { x, z, heading } = places.get('havn').dock;
    const seen = [];
    for (let i = 0; i < 1500 && document.body.dataset.sted !== ending; i++) {
      voyage.step(1 / 60);
      seen.push({
        swing: voyage.ocean.view.swing,
        off: Math.hypot(at.x - x, at.z - z),
        turned: Math.abs(Math.sin((at.heading - heading) / 2)),
        paper: voyage.paper.standing,
        model: places.get('havn').model.group.scale.y,
        depth: shore.at(camera.position.x, camera.position.z),
      });
      if (i % 4 === 0) await new Promise(resolve => setTimeout(resolve));
    }
    return seen;
  }, where);

const overWater = (name, seen) => {
  const least = Math.min(...seen.map(({ depth }) => depth));
  check(`${name}: the camera stays over the water`, least > 1, least);
};

export const castOff = async (page, name) => {
  await page.evaluate(() => window.havet.load().then(() => 1));
  const quay = await goAboard(page);
  await page.evaluate(() => {
    const voyage = window.havet.voyage();
    voyage.ocean.view.update(0, voyage.at);
  });
  samePlace(name, [quay, await houseAtSea(page)]);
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
  overWater(name, seen);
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
    samePlace(label, [await houseOnQuay(page), await houseAtSea(page)]);
    const there = seen.filter(({ swing }) => swing === 0);
    const [off, turned] = ['off', 'turned'].map(key => Math.max(...there.map(one => one[key])));
    check(
      `${label}: the boat lies still at its berth`,
      there.length > 30 && off < 0.05 && turned < 0.02,
      `${there.length} frames, ${off} m`,
    );
    overWater(label, seen);
    check(`${label}: he goes ashore to the captain`, await restsAt(page, STOPS.captain));
    const seat = await page.evaluate(() => window.seat);
    check(
      `${label}: and sits in the boat until the picture has changed`,
      seat.length > 10 && Math.max(...seat) - Math.min(...seat) < 2,
      `${seat.length} frames, ${seat[0]} to ${seat.at(-1)}`,
    );
  }
};
