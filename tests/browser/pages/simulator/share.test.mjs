import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { noWebGL } from '../../../support/no-webgl.mjs';
import { onBothScreens } from '../../../support/screens.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { PLAN, ready } from '../../../support/bakery/steps.mjs';
import { quietCheck, openBakery, tag, SHOTS } from '../../../support/bakery/visit.mjs';
import { score } from '../../../../site/bag/bake/rules.js';
import { shareText } from '../../../../site/bag/bake/compare.js';
import { encodeSeed } from '../../../../site/bag/bake/seed.js';

const BASE = await siteAddress();
const { check, finish } = createSuite();
const quiet = quietCheck(check);

const shareSuite = async (browser, label, contextOptions, { svg = false } = {}) => {
  const bake = PLAN;
  const stub = noFile => {
    window.__shared = [];
    if (!noFile) navigator.canShare = () => true;
    else navigator.canShare = undefined;
    navigator.share = async data => {
      window.__shared.push({
        title: data.title,
        text: data.text,
        file: data.files ? data.files[0] : null,
      });
    };
  };
  for (const noFile of [false, true]) {
    const variant = `${label}${svg ? ' drawn' : ''}${noFile ? ' no file' : ''}`;
    const init = [`(${stub.toString()})(${noFile});`, ...(svg ? [noWebGL] : [])];
    const { context, page } = await openBakery(browser, BASE, { device: contextOptions, init });
    await ready(page, BASE, `#${encodeSeed(bake)}`);
    await page.waitForFunction(() => !document.querySelector('#dom-efter').hidden, null, {
      timeout: 15000,
    });
    await page.click('#del');
    await page.waitForFunction(
      () => window.__shared.length > 0 || !document.querySelector('#hent').hidden,
      null,
      { timeout: 15000 },
    );
    await page.waitForTimeout(400);
    const shared = await page.evaluate(() =>
      window.__shared.map(s => ({ title: s.title, text: s.text, hasFile: Boolean(s.file) })),
    );
    const expectedText = shareText(score(bake), `${BASE}/bag/#${encodeSeed(bake)}`);
    if (!noFile) {
      check(
        `${variant}: shares a file`,
        shared.length === 1 && shared[0].hasFile,
        JSON.stringify(shared),
      );
      check(
        `${variant}: the text and the link go with the picture`,
        shared[0].text === expectedText,
        shared[0].text,
      );
      const info = await page.evaluate(async () => {
        const file = window.__shared[0].file;
        const bitmap = await createImageBitmap(file);
        const c = document.createElement('canvas');
        c.width = bitmap.width;
        c.height = bitmap.height;
        const g = c.getContext('2d');
        g.drawImage(bitmap, 0, 0);
        const colours = new Set();
        for (let y = 0; y < c.height; y += 37)
          for (let x = 0; x < c.width; x += 37)
            colours.add([...g.getImageData(x, y, 1, 1).data].join());
        const tile = g.getImageData(60 + 20, 900 + 20, 1, 1).data;
        return {
          type: file.type,
          name: file.name,
          width: bitmap.width,
          height: bitmap.height,
          colours: colours.size,
          size: file.size,
          tile: [...tile],
        };
      });
      check(
        `${variant}: picture is a 1080 by 1350 png`,
        info.type === 'image/png' &&
          info.width === 1080 &&
          info.height === 1350 &&
          info.name === 'bollesimulatoren.png',
        JSON.stringify(info),
      );
      check(
        `${variant}: picture is not blank`,
        info.colours > 40 && info.size > 100000,
        JSON.stringify(info),
      );
      mkdirSync(SHOTS, { recursive: true });
      const out = path.join(SHOTS, `del-billede-${tag(label)}${svg ? '-tegnet' : '-3d'}.png`);
      const b64 = await page.evaluate(async () => {
        const buffer = new Uint8Array(await window.__shared[0].file.arrayBuffer());
        let text = '';
        for (const byte of buffer) text += String.fromCharCode(byte);
        return btoa(text);
      });
      writeFileSync(out, Buffer.from(b64, 'base64'));
    } else {
      check(
        `${variant}: text and link go as before`,
        shared.length === 1 && !shared[0].hasFile && shared[0].text === expectedText,
        JSON.stringify(shared),
      );
      const hent = await page.locator('#hent').boundingBox();
      check(
        `${variant}: picture is offered as a download`,
        Boolean(hent) &&
          hent.height >= 43.5 &&
          (await page.locator('#hent').getAttribute('download')) === 'bollesimulatoren.png' &&
          (await page.locator('#hent').getAttribute('href')).startsWith('blob:'),
        JSON.stringify(hent),
      );
    }
    check(
      `${variant}: message says delt`,
      (await page.locator('#besked').textContent()) === 'Delt.',
    );
    await quiet(page, variant);
    await context.close();
  }
};

await onBothScreens(async (browser, label, device) => {
  await shareSuite(browser, label, device);
  await shareSuite(browser, label, device, { svg: true });
});
finish();
