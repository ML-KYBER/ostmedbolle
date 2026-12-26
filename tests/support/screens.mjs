import { chromium, devices, webkit } from './browsers.mjs';

export const PHONE = devices['iPhone 13'];
export const DESKTOP = { viewport: { width: 1440, height: 900 } };
export const SCREENS = [
  ['chromium desktop', chromium, DESKTOP],
  ['webkit iphone', webkit, PHONE],
];

/** Runs the same promises in Chromium on a computer and in WebKit on a phone. */
export const onBothScreens = async run => {
  for (const [label, engine, device] of SCREENS) {
    const browser = await engine.launch();
    await run(browser, label, device, engine);
    await browser.close();
  }
};
