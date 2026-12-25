const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const playwright = require('playwright');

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

const homeOfItsOwn = () => {
  const home = path.join(os.tmpdir(), 'bmo-firefox');
  fs.mkdirSync(path.join(home, 'Library', 'Application Support'), { recursive: true });
  return { ...process.env, HOME: home, CFFIXED_USER_HOME: home };
};

for (const type of [playwright.webkit, playwright.firefox]) {
  const launch = type.launch.bind(type);
  type.launch = async options => {
    const browser = await launch(
      type === playwright.firefox ? { env: homeOfItsOwn(), ...options } : options,
    );
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async options => {
      const context = await newContext(options);
      await context.addInitScript(quiet);
      return context;
    };
    return browser;
  };
}

const launchChromium = playwright.chromium.launch.bind(playwright.chromium);
playwright.chromium.launch = (options = {}) =>
  launchChromium({ ...options, args: [...(options.args ?? []), '--disable-audio-output'] });

module.exports = playwright;
