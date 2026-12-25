import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, devices, firefox, webkit } from 'playwright';

const quiet = () => {
  const { connect, disconnect } = AudioNode.prototype;
  const mutes = new WeakMap();
  const muted = target => {
    if (!(target instanceof AudioDestinationNode)) return target;
    if (target.context instanceof OfflineAudioContext) return target;
    if (!mutes.has(target)) {
      const mute = new GainNode(target.context, { gain: 0 });
      connect.call(mute, target);
      mutes.set(target, mute);
    }
    return mutes.get(target);
  };
  AudioNode.prototype.connect = function (target, ...ports) {
    const result = connect.call(this, muted(target), ...ports);
    return result && target;
  };
  AudioNode.prototype.disconnect = function (...args) {
    return disconnect.call(this, ...args.map(muted));
  };

  const media = HTMLMediaElement.prototype;
  const volume = Object.getOwnPropertyDescriptor(media, 'volume');
  const { play } = media;
  const wanted = new WeakMap();
  const level = element => wanted.get(element) ?? 1;
  Object.defineProperty(media, 'volume', {
    ...volume,
    get() {
      return level(this);
    },
    set(value) {
      wanted.set(this, Number(value));
      volume.set.call(this, 0);
    },
  });
  media.play = function () {
    volume.set.call(this, level(this));
    const started = play.call(this);
    volume.set.call(this, 0);
    return started;
  };
};

// Playwright adds an empty stylesheet for every picture it takes in WebKit, and the policy refuses it.
const forgetOwnStylesheet = () =>
  window.addEventListener(
    'securitypolicyviolation',
    event => {
      if (event.violatedDirective === 'style-src-elem' && !event.sourceFile)
        event.stopImmediatePropagation();
    },
    true,
  );

const homeOfItsOwn = () => {
  const home = path.join(os.tmpdir(), 'bmo-firefox');
  fs.mkdirSync(path.join(home, 'Library', 'Application Support'), { recursive: true });
  return { ...process.env, HOME: home, CFFIXED_USER_HOME: home };
};

for (const type of [webkit, firefox]) {
  const launch = type.launch.bind(type);
  type.launch = async options => {
    const browser = await launch(type === firefox ? { env: homeOfItsOwn(), ...options } : options);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async settings => {
      const context = await newContext(settings);
      await context.addInitScript(quiet);
      if (type === webkit) await context.addInitScript(forgetOwnStylesheet);
      return context;
    };
    return browser;
  };
}

// Headless Chromium draws WebGL on the processor unless it is told to use the graphics chip.
const GRAPHICS =
  process.platform === 'darwin'
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : [];
const launchChromium = chromium.launch.bind(chromium);
chromium.launch = (options = {}) =>
  launchChromium({
    ...options,
    args: [...GRAPHICS, ...(options.args ?? []), '--disable-audio-output'],
  });

export { chromium, devices, firefox, webkit };
