import { check } from '../common.mjs';

const RATE = 44100;

const render = async ([names, rate]) => {
  const { createBank } = await import('/havet/sound/bank.js');
  const rendered = async (who, filtered) => {
    const context = new OfflineAudioContext(1, rate * 1.5, rate);
    const { destination } = context;
    if (filtered) {
      const high = new BiquadFilterNode(context, { type: 'highpass', frequency: 3000 });
      high.connect(destination);
      Object.defineProperty(context, 'destination', { value: high });
    }
    createBank(context).play('talk', { who });
    return (await context.startRendering()).getChannelData(0);
  };
  const energy = data => data.reduce((sum, value) => sum + value * value, 0);
  const rows = [];
  for (const who of names) {
    const whole = await rendered(who, false);
    const high = await rendered(who, true);
    rows.push({
      who,
      peak: Math.max(...whole.map(Math.abs)),
      length: whole.findLastIndex(value => Math.abs(value) > 0.001) / rate,
      high: energy(high) / energy(whole),
    });
  }
  return rows;
};

/** Rendered without a speaker. The high part is what made it buzz. */
export const voice = async page => {
  const rows = await page.evaluate(render, [['kaptajn', 'bager', 'moeller', 'krakost'], RATE]);
  const told = JSON.stringify(rows);
  check(
    'voice: a short mumble',
    rows.every(row => row.length > 0.3 && row.length < 1),
    told,
  );
  check(
    'voice: low, but there',
    rows.every(row => row.peak > 0.05 && row.peak < 0.2),
    told,
  );
  check(
    'voice: nearly nothing above 3 kHz',
    rows.every(row => row.high < 0.0002),
    told,
  );
};
