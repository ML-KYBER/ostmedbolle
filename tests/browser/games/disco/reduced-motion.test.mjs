import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import {
  DEVICES,
  atSecond,
  distance,
  ended,
  meanColor,
  openTown,
  pictureReader,
  started,
  traces,
  typeBmo,
  standAt,
} from '../../../support/games/disco-page.mjs';

const BASE = await siteAddress();
const { check, begin, finish } = createSuite();

const stillPicture = page =>
  page.evaluate(() => [
    document.querySelector('.gade').dataset.takt,
    ...['.disko-top', '.disko-gulv', '.disko-lys', '.disko-luft'].map(name =>
      document.querySelector(name).toDataURL(),
    ),
  ]);

const dancing = page =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          a =>
            a.effect.getTiming().duration === 10000 && !a.effect.target.closest('.disko-briller'),
        ).length,
  );

const stands = async (browser, kind, dark) => {
  begin(`${kind} ${dark ? 'night' : 'day'} reduced`);
  const visit = await openTown(browser, BASE, kind, { dark, calm: true });
  const { page, troubles, close } = visit;
  const reader = await pictureReader(browser);
  await standAt(page, 4);
  const before = await page.screenshot({ animations: 'allow' });
  const { height } = page.viewportSize();
  const sky = [0, height * 0.28, 2000, height * 0.38];
  await typeBmo(page);
  await started(page);
  await atSecond(page, 3);
  const first = await stillPicture(page);
  const picture = await page.screenshot({ animations: 'allow' });
  await atSecond(page, 5.3);
  const second = await stillPicture(page);
  check(
    'lights, windows, floor and ball stand still',
    first.every((data, i) => data === second[i]),
  );
  check('nobody dances', (await dancing(page)) === 0);
  const change = distance(
    await reader.read(before, meanColor, sky),
    await reader.read(picture, meanColor, sky),
  );
  check('the evening is there', change > (dark ? 20 : 50), change);
  await ended(page);
  const left = await traces(page);
  check('nothing left behind', !left.length, left);
  check('no errors', !troubles.length, troubles);
  await reader.close();
  await close();
};

for (const engine of new Set(Object.values(DEVICES).map(device => device.engine))) {
  const browser = await engine.launch();
  for (const kind of Object.keys(DEVICES).filter(name => DEVICES[name].engine === engine))
    for (const dark of [false, true]) await stands(browser, kind, dark);
  await browser.close();
}
finish();
