import { periodsOf, timeDummyIndexSteps, trendGrowthSteps } from './hedonic.js';
import { priser } from './data.js';
import { SENSITIVITY_LIMIT, SERIES } from './facts.js';

const SLICE_MS = 8;

const nextTask = (() => {
  const channel = new MessageChannel();
  const queue = [];
  channel.port1.onmessage = () => queue.shift()?.();
  return callback => {
    queue.push(callback);
    channel.port2.postMessage(null);
  };
})();

export const bootstrapJobs = visits => ({
  trend: trendGrowthSteps(visits),
  ...Object.fromEntries(
    SERIES.map(key => [`trend:${key}`, trendGrowthSteps(visits, { deflator: priser[key].data })]),
  ),
  index: timeDummyIndexSteps(visits),
  real: timeDummyIndexSteps(visits, { deflator: priser.alt.data }),
  upTo: timeDummyIndexSteps(
    visits.filter(v => v.pris <= SENSITIVITY_LIMIT),
    { periods: periodsOf(visits) },
  ),
});

export const runInSlices = (jobs, done) => {
  const entries = Object.entries(jobs);
  const results = {};
  let current = 0;
  const slice = () => {
    const start = performance.now();
    while (current < entries.length && performance.now() - start < SLICE_MS) {
      const [name, steps] = entries[current];
      const step = steps.next();
      if (step.done) {
        results[name] = step.value;
        current++;
      }
    }
    if (current < entries.length) nextTask(slice);
    else done(results);
  };
  nextTask(slice);
};

export const afterFirstPaint = callback => requestAnimationFrame(() => setTimeout(callback, 0));

export const inTurns = tasks => {
  const queue = [...tasks];
  const run = () => {
    queue.shift()?.();
    if (queue.length) nextTask(run);
  };
  nextTask(run);
};

export const groupResults = results => ({
  index: results.index,
  real: results.real,
  upTo: results.upTo,
  trend: results.trend,
  trendBy: Object.fromEntries(SERIES.map(key => [key, results[`trend:${key}`]])),
});
