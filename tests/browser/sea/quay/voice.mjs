import { check } from '../common.mjs';

const RATE = 44100;

const render = async ([names, rate]) => {
  const { createBank } = await import('/havet/sound/bank.js');
  const rendered = async (who, type, frequency) => {
    const context = new OfflineAudioContext(1, rate * 1.5, rate);
    if (type) {
      const { destination } = context;
      const filters = [0, 1].map(() => new BiquadFilterNode(context, { type, frequency }));
      filters[0].connect(filters[1]).connect(destination);
      Object.defineProperty(context, 'destination', { value: filters[0] });
    }
    createBank(context).play('talk', { who });
    return (await context.startRendering()).getChannelData(0);
  };
  const energy = data => data.reduce((sum, value) => sum + value * value, 0);
  const rows = [];
  for (const who of names) {
    const whole = await rendered(who);
    const share = async (...filter) => energy(await rendered(who, ...filter)) / energy(whole);
    rows.push({
      who,
      peak: Math.max(...whole.map(Math.abs)),
      length: whole.findLastIndex(value => Math.abs(value) > 0.001) / rate,
      low: await share('lowpass', 300),
      above: await share('highpass', 900),
      buzz: await share('highpass', 3000),
    });
  }
  return rows;
};

/** Rendered without a speaker. A phone's speaker plays little below 300 Hz, and above 3 kHz it buzzes. */
export const voice = async page => {
  const rows = await page.evaluate(render, [['kaptajn', 'moeller', 'skorpe', 'krakost'], RATE]);
  const told = JSON.stringify(rows);
  check(
    'voice: a short mumble',
    rows.every(row => row.length > 0.3 && row.length < 1),
    told,
  );
  check(
    'voice: low, but there',
    rows.every(row => row.peak > 0.05 && row.peak < 0.14),
    told,
  );
  check(
    'voice: most of it where a phone can play it',
    rows.every(row => row.low < 0.7 && row.above < 0.3),
    told,
  );
  check(
    'voice: nearly nothing above 3 kHz',
    rows.every(row => row.buzz < 0.0005),
    told,
  );
};
