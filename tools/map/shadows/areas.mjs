import { readFileSync } from 'node:fs';
import { toLocal } from './geo.mjs';

const { revet, nybyg } = JSON.parse(readFileSync(new URL('areas.json', import.meta.url)));

const tornDown = revet.map(corners => {
  const points = corners.map(([lon, lat]) => toLocal(lon, lat));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    points,
    west: Math.min(...xs),
    east: Math.max(...xs),
    south: Math.min(...ys),
    north: Math.max(...ys),
  };
});

const isInside = ({ points, west, east, south, north }, x, y) => {
  if (x < west || x > east || y < south || y > north) return false;
  const sides = points.map(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
  });
  return sides.every(side => side >= 0) || sides.every(side => side <= 0);
};

export const dropTornDown = roofs => {
  let length = 0;
  for (let i = 0; i < roofs.length; i += 9) {
    const x = (roofs[i] + roofs[i + 3] + roofs[i + 6]) / 3;
    const y = (roofs[i + 1] + roofs[i + 4] + roofs[i + 7]) / 3;
    if (tornDown.some(area => isInside(area, x, y))) continue;
    if (length !== i) roofs.copyWithin(length, i, i + 9);
    length += 9;
  }
  return roofs.subarray(0, length);
};

export const rebuiltAreas = nybyg;

export const isRebuilt = (lon, lat) => {
  const [x, y] = toLocal(lon, lat);
  return nybyg.some(area => {
    const [centreX, centreY] = toLocal(area.lon, area.lat);
    return Math.hypot(x - centreX, y - centreY) < area.radius;
  });
};
