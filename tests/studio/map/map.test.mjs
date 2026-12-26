import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';
import { importPlaces, startSignedIn } from '../../support/studio-server.mjs';
import { pickerSuite } from './picking-a-point.mjs';
import { motionSuite } from './reduced-motion.mjs';
import { previewSuite } from './the-preview-map.mjs';
import { wiredSuite } from './wired-into-the-editor.mjs';
import { frameSuite } from './the-frame-around-the-map.mjs';
import { check, finish } from './common.mjs';

const ONLY = process.env.STUDIO_ONLY || '';

async function engineRun(name, launcher, places) {
  const browser = await launcher.launch(
    name === 'chromium' ? { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
  const server = await startSignedIn();
  try {
    if (!ONLY || ONLY === 'module') {
      await pickerSuite(name, server, browser);
      await motionSuite(name, server, browser);
      await previewSuite(name, server, browser, places);
    }
    if (!ONLY || ONLY === 'wired') {
      importPlaces(server.env);
      await wiredSuite(name, server, browser);
      await frameSuite(name, server, browser);
    }
  } finally {
    await browser.close();
    server.stop();
  }
}

async function run() {
  const module = await import(pathToFileURL(path.join(ROOT, 'site', 'kort', 'steder.js')).href);
  const places = module.steder
    .filter(item => item.lat > 55.62 && item.lat < 55.75 && item.lon > 12.45 && item.lon < 12.65)
    .slice(0, 12);
  try {
    await engineRun('chromium', chromium, places);
    await engineRun('webkit', webkit, places);
  } catch (error) {
    check(
      'the suite runs to the end',
      false,
      String(error.stack).split('\n').slice(0, 3).join(' | '),
    );
  }
  finish();
}

run();
