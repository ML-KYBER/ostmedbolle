import { readFile } from 'node:fs/promises';
import path from 'node:path';
import * as plan from '../../site/kort/js/route/route-plan.js';
import { steder } from '../../site/kort/steder.js';
import { ROOT } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

// The walking graph is read from disk, and the worker answers as it would to the page.
const graphBytes = await readFile(path.join(ROOT, 'site/kort/gang.bin'));
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  arrayBuffer: async () =>
    graphBytes.buffer.slice(graphBytes.byteOffset, graphBytes.byteOffset + graphBytes.length),
});
let answer = null;
globalThis.self = { postMessage: message => answer?.(message) };
await import('../../site/kort/js/route/route-worker.js');

const ask = data =>
  new Promise(resolve => {
    answer = resolve;
    self.onmessage({ data });
  });

const metresBetween = (a, b) => {
  const lat = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  return Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(lat));
};

const lineLength = line =>
  line
    .slice(1)
    .reduce(
      (sum, [lon, lat], i) =>
        sum + metresBetween({ lat, lon }, { lat: line[i][1], lon: line[i][0] }),
      0,
    );

const inside = p => p.lat > 55.6 && p.lat < 55.74 && p.lon > 12.45 && p.lon < 12.68;
const local = steder.filter(inside);
check('most of the places lie in the area', local.length > steder.length / 2, local.length);

const ready = await ask({ id: 1, type: 'load' });
check('graph loads', ready.ready === true, JSON.stringify(ready));

for (let i = 0; i < local.length; i += 6) {
  const group = local.slice(i, i + 6);
  const result = await ask({
    id: 2,
    type: 'route',
    points: group.map(p => ({ lat: p.lat, lon: p.lon })),
  });
  group.forEach((p, j) => check(`snaps ${p.slug}`, result.reachable[j]));
  for (let a = 0; a < group.length; a++)
    for (let b = 0; b < group.length; b++) {
      if (a === b) continue;
      const walk = result.metres[a][b];
      const straight = metresBetween(group[a], group[b]);
      if (straight > 5000) continue;
      check(
        `walk ${group[a].slug} to ${group[b].slug} is plausible`,
        walk != null && walk >= straight * 0.98 && walk <= straight * 2.2 + 150,
        `${walk} vs ${Math.round(straight)}`,
      );
      if (walk == null) continue;
      const drawn = lineLength(result.lines[a][b]);
      check(
        `line ${group[a].slug} to ${group[b].slug} matches its length`,
        Math.abs(drawn - walk) <= Math.max(40, walk * 0.06),
        `${Math.round(drawn)} vs ${walk}`,
      );
      const line = result.lines[a][b];
      check(
        `line ${group[a].slug} to ${group[b].slug} starts and ends at the places`,
        Math.abs(line[0][0] - group[a].lon) < 1e-5 &&
          Math.abs(line[0][1] - group[a].lat) < 1e-5 &&
          Math.abs(line.at(-1)[0] - group[b].lon) < 1e-5 &&
          Math.abs(line.at(-1)[1] - group[b].lat) < 1e-5,
      );
      check(
        `walk ${group[a].slug} and ${group[b].slug} is symmetric`,
        Math.abs(walk - result.metres[b][a]) <= 2,
        `${walk} vs ${result.metres[b][a]}`,
      );
    }
}

const started = performance.now();
const six = await ask({
  id: 3,
  type: 'route',
  points: [
    { lat: 55.6761, lon: 12.5683 },
    ...local.slice(0, 5).map(p => ({ lat: p.lat, lon: p.lon })),
  ],
});
const routeTime = performance.now() - started;
check('six point matrix under 600 ms in Node', routeTime < 600, routeTime);
check(
  'six point matrix is full',
  six.metres.every(row => row.every(v => v != null)),
);

const far = await ask({
  id: 4,
  type: 'route',
  points: [
    { lat: 56.15, lon: 10.2 },
    { lat: 55.69, lon: 12.55 },
  ],
});
check(
  'a point outside the graph is unreachable',
  far.reachable[0] === false && far.reachable[1] === true,
);

check('permutations of 5', plan.permutations([1, 2, 3, 4, 5]).length === 120);
check('combinations 12 choose 4', plan.combinations([...Array(12).keys()], 4).length === 495);
check(
  'walk minutes',
  plan.walkMinutes(800) === 10 && plan.walkMinutes(0) === 0 && plan.walkMinutes(10) === 1,
);
check(
  'clock wraps the week',
  JSON.stringify(plan.clockOf(7 * 1440 + 61)) === '{"day":0,"minutes":61}',
);

const hoursOf = intervals => Array.from({ length: 7 }, () => intervals);

const statusAt = (place, clock) => {
  if (!place.t) return null;
  for (const [opens, closes] of place.t[clock.day])
    if (clock.minutes >= opens && clock.minutes < closes) return { open: true, closes };
  return { open: false };
};

const early = { slug: 'early', t: hoursOf([[420, 600]]) };
const late = { slug: 'late', t: hoursOf([[540, 1080]]) };
const unknown = { slug: 'unknown' };
const metres = [
  [0, 800, 800, 800],
  [800, 0, 1600, 800],
  [800, 1600, 0, 800],
  [800, 800, 800, 0],
];
const stops = [
  { place: late, point: 1 },
  { place: early, point: 2 },
  { place: unknown, point: 3 },
];
const best = plan.bestOrder({
  stops,
  metres,
  start: 0,
  end: null,
  startTime: 1440 + 500,
  stay: 15,
  statusAt,
});
check(
  'the early place comes first',
  best.order[0].place === early,
  best.order.map(s => s.place.slug).join(),
);
check('no problems in the best order', best.problems === 0, best.problems);
check(
  'unknown hours are marked unknown',
  best.visits.find(v => v.stop.place === unknown).check.kind === 'ukendt',
);
const tooLate = plan.bestOrder({
  stops: [{ place: early, point: 2 }],
  metres,
  start: 0,
  end: null,
  startTime: 1440 + 590,
  stay: 15,
  statusAt,
});
check(
  'arriving after closing is a problem',
  tooLate.problems === 1 && tooLate.visits[0].check.kind === 'lukket',
);
const closing = plan.bestOrder({
  stops: [{ place: early, point: 2 }],
  metres,
  start: 0,
  end: null,
  startTime: 1440 + 580,
  stay: 15,
  statusAt,
});
check(
  'arriving just before closing is flagged',
  closing.visits[0].check.kind === 'lukket' || closing.visits[0].check.kind === 'lukker',
  closing.visits[0].check.kind,
);
const nearClose = plan.visitCheck({ open: true, closes: 600, minutes: 590 }, 15);
check('ten minutes left with a 15 minute stay closes on you', nearClose.kind === 'lukker');
check(
  'overnight closing counts from the night',
  plan.visitCheck({ open: true, closes: 1500, minutes: 30 }, 15).kind === 'aaben',
);

const withEnd = plan.schedule({
  order: [stops[0]],
  metres,
  start: 0,
  end: 0,
  startTime: 1440 + 600,
  stay: 15,
  statusAt,
});
check('a return leg is walked', withEnd.endLeg.metres === 800 && withEnd.metres === 1600);

const pool = [
  { slug: 'a', score: 6, place: late, point: 1 },
  { slug: 'b', score: 3, place: late, point: 2 },
  { slug: 'c', score: 5.5, place: late, point: 3 },
];
const pick = plan.suggest({
  pool,
  size: 2,
  metres,
  start: 0,
  startTime: 1440 + 600,
  stay: 15,
  statusAt,
  openOnly: true,
});
check('the suggestion takes the best two', pick.key === 'a+c', pick?.key);
const second = plan.suggest({
  pool,
  size: 2,
  metres,
  start: 0,
  startTime: 1440 + 600,
  stay: 15,
  statusAt,
  openOnly: true,
  skip: [pick.key],
});
check('another try gives another set', second.key !== pick.key, second?.key);
const closedPool = plan.suggest({
  pool: [{ slug: 'e', score: 6, place: early, point: 1 }],
  size: 1,
  metres,
  start: 0,
  startTime: 1440 + 900,
  stay: 15,
  statusAt,
  openOnly: true,
});
check('open only leaves out closed places', closedPool === null);

const unsure = { slug: 'u', score: 7, place: unknown, point: 2 };
const withUnsure = openOnly =>
  plan.suggest({
    pool: [unsure, pool[0], pool[2]],
    size: 2,
    metres,
    start: 0,
    startTime: 1440 + 600,
    stay: 15,
    statusAt,
    openOnly,
  });
check(
  'open only leaves out places with unknown hours',
  withUnsure(true).key === 'a+c',
  withUnsure(true).key,
);
check(
  'without open only unknown hours may join',
  withUnsure(false).key === 'c+u',
  withUnsure(false).key,
);
check(
  'places with unknown hours do not fill up the candidates',
  !plan.mayBeSuggested(unknown, true) &&
    plan.mayBeSuggested(unknown, false) &&
    plan.mayBeSuggested(late, true),
);

const P = (lat, lon) => ({ lat, lon });
const five = [P(55.1, 12.1), P(55.2, 12.2), P(55.3, 12.3), P(55.4, 12.4), P(55.5, 12.5)];
const sixPoints = [...five, P(55.6, 12.6)];
const parse = href => new URL(href).searchParams;
let links = plan.handoffLinks({ points: five, fromHere: false, apple: false, phone: true });
check('google: five points fit one phone link', links.length === 1, links.length);
let q = parse(links[0]);
check(
  'google: origin, three waypoints, destination, walking',
  q.get('api') === '1' &&
    q.get('origin') === '55.100000,12.100000' &&
    q.get('destination') === '55.500000,12.500000' &&
    q.get('waypoints').split('|').length === 3 &&
    q.get('travelmode') === 'walking',
  links[0],
);
links = plan.handoffLinks({ points: sixPoints, fromHere: false, apple: false, phone: true });
check('google: six points split in two on a phone', links.length === 2);
check(
  'google: the second part starts where the first ends',
  parse(links[1]).get('origin') === parse(links[0]).get('destination'),
);
links = plan.handoffLinks({ points: five, fromHere: true, apple: false, phone: true });
check('google: from here, five stops need two links', links.length === 2, links.length);
check('google: from here has no origin', !parse(links[0]).has('origin'));
check(
  'google: the second part continues from the fourth stop',
  parse(links[1]).get('origin') === '55.400000,12.400000',
  links[1],
);
links = plan.handoffLinks({ points: sixPoints, fromHere: false, apple: false, phone: false });
check('google: a computer takes six points at once', links.length === 1);
links = plan.handoffLinks({ points: five, fromHere: false, apple: true });
q = parse(links[0]);
check(
  'apple: source, destination, three waypoints, walking',
  links.length === 1 &&
    links[0].startsWith('https://maps.apple.com/directions?') &&
    q.get('source') === '55.100000,12.100000' &&
    q.get('destination') === '55.500000,12.500000' &&
    q.getAll('waypoint').length === 3 &&
    q.get('mode') === 'walking',
  links[0],
);
links = plan.handoffLinks({ points: five, fromHere: true, apple: true });
check(
  'apple: from here has no source and four waypoints',
  !parse(links[0]).has('source') && parse(links[0]).getAll('waypoint').length === 4,
);
links = plan.handoffLinks({ points: five, fromHere: true, apple: true, appleStops: false });
check(
  'apple: old systems get the first stop',
  links[0] === 'https://maps.apple.com/?daddr=55.100000,12.100000',
);
check(
  'apple: iOS 18.4 takes stops',
  plan.appleSupportsStops('Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X)'),
);
check(
  'apple: iOS 17.5 does not',
  !plan.appleSupportsStops('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)'),
);
check(
  'apple: a Mac is assumed current',
  plan.appleSupportsStops('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'),
);

finish();
