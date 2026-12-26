import { workerData } from 'node:worker_threads';
import { CITY_LATITUDE } from './geo.mjs';
import { cellAt, heightAt } from './surface.mjs';

const { task, edges, heights, kept, turn } = workerData;
const RADIANS = Math.PI / 180;
const LATITUDE = CITY_LATITUDE * RADIANS;
const TILT = 23.44 * RADIANS;
const LOWEST_SUN = 0.05;
const BATCH = 4096;
const OPEN = 0.5;
const REACHED = 1.2;
const GAIN = 1;
const ALTITUDES = 8;

const altitudeAt = (azimuth, declination) => {
  const sine = Math.sin(LATITUDE);
  const cosine = Math.cos(LATITUDE) * Math.cos(azimuth);
  return (
    Math.asin(Math.min(1, Math.sin(declination) / Math.hypot(sine, cosine))) -
    Math.atan2(cosine, sine)
  );
};

const directions = [];
for (let degrees = 42; degrees <= 318; degrees += 12) {
  const azimuth = degrees * RADIANS;
  const highest = altitudeAt(azimuth, TILT);
  const lowest = Math.max(LOWEST_SUN, altitudeAt(azimuth, -TILT) || 0);
  if (highest <= LOWEST_SUN) continue;
  directions.push({
    east: Math.sin(azimuth),
    north: Math.cos(azimuth),
    highest: Math.tan(highest),
    lowest: Math.tan(lowest),
    stretches: Array.from(
      { length: ALTITUDES },
      (_, i) => 1 / Math.tan(lowest + (highest - lowest) * (i / (ALTITUDES - 1)) ** 1.5),
    ),
  });
}

const stepAt = distance => Math.max(0.6, distance * 0.05);
const slackAt = distance => (distance < 1.25 ? -0.3 : 0.1 * Math.min(distance, 2.5));

const lowestFreeSun = ({ east, north, highest, lowest }, x, y, height) => {
  let slope = lowest;
  for (let t = 0.75; t < 140 && slope < highest; t += stepAt(t)) {
    if (t > 20 && (60 - height) / t < slope) break;
    const above = heightAt(heights, x + east * t, y + north * t) - height + slackAt(t);
    slope = Math.max(slope, above / t);
  }
  return slope;
};

const reachesGround = (x, y, height) =>
  directions.some(direction => {
    const { east, north, highest } = direction;
    const lowest = lowestFreeSun(direction, x, y, height);
    if (lowest >= highest) return false;
    let free = Infinity;
    let reached = 0;
    for (let t = 0.75; t < 420; t += stepAt(t)) {
      const slope = height / t;
      if (slope < lowest || free < lowest) return false;
      const roof = heightAt(heights, x - east * t, y - north * t);
      if (roof < OPEN && slope <= free && (reached += stepAt(t)) >= REACHED) return true;
      free = Math.min(free, (height - roof - slackAt(t)) / t);
    }
    return false;
  });

const samplesAlong = (edge, spacing, most, test) => {
  const [ax, ay, az, bx, by, bz] = edges.subarray(edge * 6, edge * 6 + 6);
  const count = Math.max(1, Math.min(most, Math.round(Math.hypot(bx - ax, by - ay) / spacing)));
  for (let i = 0; i < count; i++) {
    const share = (i + 0.5) / count;
    if (test(ax + (bx - ax) * share, ay + (by - ay) * share, az + (bz - az) * share)) return true;
  }
  return false;
};

const distances = new Float64Array(400);
const tops = new Float64Array(400);

const addsShadow = covered => (x, y, height) =>
  directions.some(({ east, north, stretches }) => {
    let count = 0;
    const note = distance => {
      const cell = cellAt(x - east * distance, y - north * distance);
      if (cell < 0 || !covered[cell]) return;
      distances[count] = distance;
      tops[count++] = covered[cell] / 100;
    };
    note(0);
    for (let t = 0.5; t < 45; t += Math.max(0.5, t * 0.06)) {
      note(t);
      note(-t);
    }
    return stretches.some(stretch => {
      const reach = height * stretch;
      let shaded = 0;
      for (let i = 0; i < count; i++) shaded = Math.max(shaded, distances[i] + tops[i] * stretch);
      if (reach - shaded < GAIN) return false;
      let open = 0;
      for (let t = Math.max(shaded + 0.25, 0.75); t <= reach; t += 0.5)
        if (heightAt(heights, x - east * t, y - north * t) < OPEN && (open += 0.5) >= GAIN)
          return true;
      return false;
    });
  });

const markCovered = (covered, edge) => {
  const [ax, ay, az, bx, by, bz] = edges.subarray(edge * 6, edge * 6 + 6);
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25));
  for (let step = 0; step <= steps; step++) {
    const share = step / steps;
    const cell = cellAt(ax + (bx - ax) * share, ay + (by - ay) * share);
    if (cell >= 0)
      covered[cell] = Math.max(covered[cell], Math.round((az + (bz - az) * share) * 100));
  }
};

const tasks = {
  reaching() {
    for (;;) {
      const start = Atomics.add(turn, 0, BATCH);
      if (start >= kept.length) return;
      const end = Math.min(kept.length, start + BATCH);
      for (let edge = start; edge < end; edge++)
        kept[edge] = samplesAlong(edge, 4, 7, reachesGround) ? 1 : 0;
    }
  },
  covered() {
    const { covered, order, starts, blockColumns, phase } = workerData;
    const test = addsShadow(covered);
    for (;;) {
      const block = Atomics.add(turn, 0, 1);
      if (block >= starts.length - 1) return;
      const column = block % blockColumns;
      const row = Math.floor(block / blockColumns);
      if ((column & 1) + (row & 1) * 2 !== phase) continue;
      for (let i = starts[block]; i < starts[block + 1]; i++) {
        if (!samplesAlong(order[i], 3, 9, test)) continue;
        kept[order[i]] = 1;
        markCovered(covered, order[i]);
      }
    }
  },
};

tasks[task]();
