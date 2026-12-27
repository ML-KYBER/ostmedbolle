import { comesTrue } from '../../../support/comes-true.mjs';
import { check, lines } from '../common.mjs';
import { STOPS, landed, place, restsAt } from './place.mjs';

const WATER = 0.32;

const drag = async (page, distance, { y = WATER, from = 0.5 } = {}) => {
  const { width, height } = page.viewportSize();
  const start = width * from - distance / 2;
  await page.mouse.move(start, height * y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(start + (distance * i) / 8, height * y);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
};

const cards = page => page.locator('dialog[open]').count();

export const drags = async (page, name) => {
  await landed(page);
  const before = await place(page);
  await drag(page, 160, { y: 0.55, from: 0.4 });
  const released = await place(page);
  await page.waitForTimeout(700);
  const after = await place(page);
  check(
    `${name}: the quay follows the finger, also from a house`,
    released.x < before.x - 60,
    `${before.x} -> ${released.x}`,
  );
  check(`${name}: and coasts`, after.x < released.x - 20, `${released.x} -> ${after.x}`);
  check(`${name}: and opens nothing`, (await cards(page)) === 0);
  for (let i = 0; i < 9; i++) {
    await drag(page, 260);
    await page.waitForTimeout(250);
    if ((await place(page)).x < STOPS.sign + 3) break;
  }
  check(`${name}: stops at the sign`, await restsAt(page, STOPS.sign), (await place(page)).x);
};

export const arrows = async (page, name) => {
  await landed(page);
  const [back, onwards] = [page.locator('.gade-pil.venstre'), page.locator('.gade-pil.hoejre')];
  await back.click();
  check(`${name}: a tap steps to the board`, await restsAt(page, STOPS.board));
  const box = await onwards.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);
  const held = await place(page);
  await page.mouse.up();
  check(`${name}: held, he walks`, held.x > STOPS.board + 100, held.x);
  await page.keyboard.press('End');
  check(`${name}: End goes to the boat`, await restsAt(page, STOPS.boat));
  check(
    `${name}: no arrow where the quay ends`,
    await comesTrue(onwards.waitFor({ state: 'hidden' })),
  );
  await page.keyboard.press('Home');
  check(`${name}: Home goes to the sign`, await restsAt(page, STOPS.sign));
  check(
    `${name}: and the arrow there says where it leads`,
    (await back.getAttribute('aria-label')) === lines.PAGE.back,
  );
};

/** A real finger, on the boathouse. */
export const finger = async (page, name) => {
  if (page.context().browser().browserType().name() !== 'chromium') return;
  await landed(page);
  const client = await page.context().newCDPSession(page);
  const touch = (type, ...points) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(x => ({ x, y: 480 })),
    });
  await touch('touchStart', 120);
  for (let x = 130; x <= 300; x += 10) {
    await touch('touchMove', x);
    await page.waitForTimeout(12);
  }
  await touch('touchEnd');
  await page.waitForTimeout(900);
  const { x } = await place(page);
  check(`${name}: moves the quay and coasts`, x < STOPS.boathouse - 260, x);
  check(`${name}: and opens nothing`, (await cards(page)) === 0);
};

/** Between the ends the quay moves and he does not. */
export const steady = async (page, name) => {
  await page.keyboard.press('Home');
  await restsAt(page, STOPS.sign);
  const seen = [];
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 30; i++) {
    seen.push(await place(page));
    await page.waitForTimeout(40);
  }
  await page.keyboard.up('ArrowRight');
  const mid = seen.filter(({ x }) => x > 200 && x < 850).map(({ screen }) => screen);
  const spread = Math.max(...mid) - Math.min(...mid);
  check(`${name}: he keeps his place on the screen`, mid.length > 4 && spread < 4, spread);
};

const inTown = page => comesTrue(page.waitForURL(url => url.pathname === '/', { timeout: 15000 }));

export const leaves = async (page, name) => {
  await landed(page);
  await page.keyboard.down('ArrowLeft');
  check(`${name}: on past the signpost is the town`, await inTown(page));
  await page.keyboard.up('ArrowLeft');
  check(
    `${name}: and he stands at its barrier`,
    await comesTrue(page.waitForSelector('.havn-vink.vist', { timeout: 15000 })),
  );
};

export const leavesInTwo = async (page, name) => {
  await page.keyboard.press('Home');
  await restsAt(page, STOPS.sign);
  await page.waitForTimeout(500);
  check(`${name}: the sign lets him stand`, new URL(page.url()).pathname === '/havet/');
  await page.locator('.gade-pil.venstre').click();
  check(`${name}: and a new push goes on`, await inTown(page));
};

export const wheel = async (page, name) => {
  await landed(page);
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height * WATER);
  await page.mouse.wheel(0, -120);
  check(`${name}: a notch steps to the board`, await restsAt(page, STOPS.board));
};

export const keys = async (page, name) => {
  await landed(page);
  await page.keyboard.press('a');
  await restsAt(page, STOPS.board);
  await page.keyboard.press('ArrowDown');
  check(`${name}: arrow down goes in`, await comesTrue(page.waitForSelector('dialog[open] h2')));
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
  await page.keyboard.press('m');
  check(
    `${name}: M opens the chart, as at sea`,
    await comesTrue(page.waitForSelector('.kort-raekke')),
  );
};

/** Enter belongs to the stop where he stands, not to the arrow or to the stop he left. */
export const enterAfterArrow = async (page, name) => {
  await landed(page);
  await page.keyboard.press('Tab');
  await page.locator('.stop-kaptajn').focus();
  await restsAt(page, STOPS.captain);
  for (const stop of [STOPS.boathouse, STOPS.board]) {
    await page.locator('.gade-pil.venstre').click();
    await restsAt(page, stop);
  }
  const focused = await page.evaluate(() => document.activeElement.className);
  check(`${name}: a click on the arrow leaves no focus behind`, !focused, focused);
  await page.keyboard.press('Enter');
  const opened = await comesTrue(page.waitForSelector('dialog[open] h2'));
  check(`${name}: Enter opens the board he stands at`, opened);
  check(`${name}: and he stays there`, await restsAt(page, STOPS.board), (await place(page)).x);
};

export const calm = async (page, name) => {
  await landed(page);
  await drag(page, 100);
  const pulled = STOPS.boathouse - (await place(page)).x;
  check(`${name}: a finger still moves the quay`, Math.abs(pulled - 125.6) < 4, pulled);
  await page.keyboard.press('End');
  await restsAt(page, STOPS.boat);
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(100);
  const board = await place(page);
  check(`${name}: a step takes no time`, Math.abs(board.x - STOPS.board) < 3, board.x);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowLeft');
  check(`${name}: three steps to the town`, await inTown(page));
};

const stays = async (page, wait = 2500) => {
  await page.waitForTimeout(1000);
  const before = await place(page);
  await page.waitForTimeout(wait);
  const after = await place(page);
  const still = Math.abs(after.x - before.x) < 1;
  return still && (await page.evaluate(() => document.body.dataset.sted)) === 'kaj';
};

const shutCard = async page => {
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
};

/** An errand that was on its way is given up when a card opens. */
export const behindCards = async (page, name) => {
  await landed(page);
  for (const [stop, key] of [
    ['by', 'm'],
    ['jolle', 'k'],
    ['tavle', 'b'],
  ]) {
    await page.locator(`.stop-${stop}`).dispatchEvent('click');
    await page.waitForTimeout(120);
    await page.keyboard.press(key);
    await page.waitForSelector('dialog[open]');
    const held = await stays(page);
    check(`${name}: on the way to ${stop}, ${key} stops him`, held, (await place(page)).x);
    check(`${name}: and only that card is open`, (await cards(page)) === 1);
    await shutCard(page);
    check(`${name}: and he stays when it is shut`, await stays(page, 900));
  }
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(200);
  await page.keyboard.press('m');
  await page.waitForSelector('dialog[open]');
  const heldKey = await stays(page);
  check(`${name}: a held arrow stops too`, heldKey, (await place(page)).x);
  await page.keyboard.up('ArrowLeft');
  await shutCard(page);
  await page.keyboard.press('End');
  await restsAt(page, STOPS.boat);
  await page.keyboard.press('Enter');
  await page.locator('#ost-chip').dispatchEvent('click');
  check(`${name}: no card over the boat that casts off`, (await cards(page)) === 0);
};

export const behindTalk = async (page, name) => {
  await landed(page);
  await page.locator('.stop-kaptajn').dispatchEvent('click');
  await page.waitForSelector('.dialogue:not(.ud) .dialogue-knap');
  await page.keyboard.press('ArrowLeft');
  const { width, height } = page.viewportSize();
  await page.mouse.click(width * 0.1, height * 0.2);
  await page.mouse.wheel(0, -120);
  check(`${name}: nothing walks while he talks`, await stays(page, 1500));
};

const roll = async (page, { pushes, every = 40, size = 60 }) => {
  for (let i = 0; i < pushes; i++) {
    await page.mouse.wheel(-Math.max(2, size * 0.95 ** i), 0);
    await page.waitForTimeout(every);
  }
};

/** The swipe that led here goes on rolling, on the way in from the town and from the sea. */
export const rollsIn = async (page, name) => {
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height * WATER);
  for (const [from, spot] of [
    ['by', STOPS.boathouse],
    ['hav', STOPS.captain],
  ]) {
    await page.evaluate(side => {
      window.havet.quay.leave();
      window.havet.quay.enter({ from: side });
    }, from);
    await roll(page, { pushes: 50 });
    check(`${name}: he stays where he landed, from ${from}`, await restsAt(page, spot));
    await page.waitForTimeout(400);
    await roll(page, { pushes: 6 });
    await page.waitForTimeout(600);
    const { x } = await place(page);
    check(`${name}: and a new push moves him, from ${from}`, x < spot - 60, x);
  }
};

/** The page is busy for a moment, and the wheel rolls on with all it gathered. */
const rollWhileBusy = (page, gathered) =>
  page.evaluate(async times => {
    const next = () => new Promise(requestAnimationFrame);
    const push = deltaX => {
      const how = { deltaX, bubbles: true, cancelable: true };
      document.querySelector('.kaj').dispatchEvent(new WheelEvent('wheel', how));
    };
    window.havet.quay.leave();
    window.havet.quay.enter({ from: 'by' });
    const from = performance.now();
    while (performance.now() - from < 1500) {
      push(-30);
      await next();
    }
    const busyFrom = performance.now();
    while (performance.now() - busyFrom < 400);
    push(-30 * times);
    for (let i = 0; i < 30; i++) {
      await next();
      push(-30 * 0.95 ** i);
    }
  }, gathered);

export const rollsInBusy = async (page, name) => {
  for (const [what, gathered] of [
    ['a busy page is not a rest', 1],
    ['nor what the wheel gathered in it a push', 8],
  ]) {
    await rollWhileBusy(page, gathered);
    check(`${name}: ${what}`, await restsAt(page, STOPS.boathouse), (await place(page)).x);
  }
};

const enterWithButtonDown = page =>
  page.evaluate(() => {
    window.havet.quay.leave();
    window.havet.quay.enter({ from: 'by' });
  });

export const mouseUpElsewhere = async (page, name) => {
  await landed(page);
  const { width, height } = page.viewportSize();
  const button = await page.locator('#knap-hjem').boundingBox();
  const beside = [button.x + button.width + 3, button.y + button.height / 2];
  await page.mouse.move(...beside);
  await page.mouse.down();
  await page.mouse.move(beside[0] - 5, beside[1]);
  await page
    .locator('#knap-hjem')
    .evaluate(node =>
      node.addEventListener('click', event => event.stopImmediatePropagation(), true),
    );
  await page.mouse.up();
  await page.mouse.move(width * 0.8, height * WATER, { steps: 8 });
  check(`${name}: the quay lets go of the mouse`, await restsAt(page, STOPS.boathouse));
  await page.locator('.kaj').evaluate(quay => {
    window.grips = 0;
    quay.addEventListener('gotpointercapture', () => window.grips++);
  });
  for (const [act, x] of [
    ['let go', 0.3],
    ['dragged', 0.8],
  ]) {
    await page.mouse.move(width * 0.3, height * WATER);
    await page.mouse.down();
    await enterWithButtonDown(page);
    await landed(page);
    await page.mouse.move(width * x, height * WATER, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    const at = (await place(page)).x;
    const stands = Math.abs(at - STOPS.boathouse) < 3;
    check(`${name}: a button held on arrival and then ${act} moves nothing`, stands, at);
  }
  const grips = await page.evaluate(() => window.grips);
  check(`${name}: and the quay never takes hold of that mouse`, grips === 0, grips);
};

/** Thumb on the arrow, another finger on the water. */
export const twoFingers = async (page, name) => {
  if (page.context().browser().browserType().name() !== 'chromium') return;
  await landed(page);
  const box = await page.locator('.gade-pil.venstre').boundingBox();
  const thumb = { id: 1, x: box.x + 20, y: box.y + 20 };
  const other = { id: 2, x: 250, y: 300 };
  const client = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', thumb);
  await page.waitForTimeout(250);
  await touch('touchStart', thumb, other);
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', thumb, { ...other, x: other.x - i * 6, y: other.y - i * 6 });
    await page.waitForTimeout(16);
  }
  const before = await place(page);
  await page.waitForTimeout(350);
  const after = await place(page);
  await touch('touchEnd');
  check(`${name}: the held arrow walks on`, after.x < before.x - 150, `${before.x} -> ${after.x}`);
};

const touchActionOf = (page, selector) =>
  page.locator(selector).evaluate(node => getComputedStyle(node).touchAction);

const zoom = page => page.evaluate(() => visualViewport.scale);

/** The events of a finger, for WebKit, which takes no real ones from a test. */
export const playFinger = (page, from = 300, to = 100) =>
  page.locator('.kaj').evaluate(
    async (quay, [from, to]) => {
      const capture = quay.setPointerCapture;
      quay.setPointerCapture = () => {};
      const send = (type, clientX) => {
        const clientY = 300;
        const pointer = { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX, clientY };
        const all = { bubbles: true, cancelable: true };
        quay.dispatchEvent(new PointerEvent(`pointer${type}`, { ...all, ...pointer }));
        if (type !== 'move') return true;
        return !quay.dispatchEvent(new Event('touchmove', all));
      };
      send('down', from);
      const held = [];
      for (let i = 1; i <= 20; i++) {
        held.push(send('move', from + ((to - from) * i) / 20));
        await new Promise(requestAnimationFrame);
      }
      send('up', to);
      quay.setPointerCapture = capture;
      return held.every(Boolean) && scrollX === 0 && scrollY === 0;
    },
    [from, to],
  );

/** Two fingers zoom and one finger walks, on the quay as in the street. */
export const pinch = async (page, name) => {
  await landed(page);
  const quay = await touchActionOf(page, '.kaj');
  await page.keyboard.press('Home');
  await restsAt(page, STOPS.sign);
  check(`${name}: the page is held while a finger drags`, await playFinger(page));
  await page.waitForTimeout(900);
  const { x: dragged } = await place(page);
  check(`${name}: and the quay goes along and coasts`, dragged > STOPS.sign + 260, dragged);
  if (page.context().browser().browserType().name() === 'chromium') {
    const client = await page.context().newCDPSession(page);
    const fingers = (type, ...spots) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: spots.map((x, id) => ({ id, x, y: 300 })),
      });
    await fingers('touchStart', 300);
    for (let x = 290; x >= 100; x -= 10) {
      await fingers('touchMove', x);
      await page.waitForTimeout(12);
    }
    const { offsetLeft, pageTop, scrolled } = await page.evaluate(() => ({
      offsetLeft: visualViewport.offsetLeft,
      pageTop: visualViewport.pageTop,
      scrolled: [scrollX, scrollY],
    }));
    await fingers('touchEnd');
    const still = [offsetLeft, pageTop, ...scrolled].every(part => part === 0);
    check(`${name}: one finger moves the quay and not the page`, still && (await zoom(page)) === 1);
    await fingers('touchStart', 180, 210);
    for (let i = 1; i <= 12; i++) {
      await fingers('touchMove', 180 - i * 10, 210 + i * 10);
      await page.waitForTimeout(16);
    }
    await fingers('touchEnd');
    check(`${name}: two fingers zoom`, (await zoom(page)) > 1.3, await zoom(page));
  }
  await page.goto(new URL('/', page.url()).href);
  await page.waitForFunction(() => document.querySelector('.gade-strip')?.style.touchAction);
  const street = await touchActionOf(page, '.gade-strip');
  check(`${name}: the same as the street`, quay === street, `${quay} and ${street}`);
};

const STREET = { slowest: 602, fastest: 891 };

/** The street walks 602 to 890 pixels a second on these screens. */
export const pace = async (page, name) => {
  await landed(page);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [1440, 900],
    [1313, 616],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    await page.keyboard.press('End');
    await restsAt(page, STOPS.boat);
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(380);
    const speed = await page.evaluate(async () => {
      const hero = document.querySelector('.kaj-helt');
      const across = () => new DOMMatrix(hero.style.transform).e;
      const next = () => new Promise(requestAnimationFrame);
      const [from, since] = [await next(), across()];
      let now = from;
      while (now - from < 250) now = await next();
      return ((since - across()) / (now - from)) * 1000;
    });
    await page.keyboard.up('ArrowLeft');
    const fits = speed > STREET.slowest * 0.97 && speed < STREET.fastest * 1.03;
    check(`${name}: ${width}x${height} is as fast as the street`, fits, Math.round(speed));
  }
};
