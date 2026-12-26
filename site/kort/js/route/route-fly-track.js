export const STEP = 20;
const LOOK = 60;
const METRES = 111320;

export const buildTrack = (coordinates, marks) => {
  const cosLat = Math.cos((coordinates[0][1] * Math.PI) / 180);
  const flat = coordinates.map(([lon, lat]) => [lon * METRES * cosLat, lat * METRES]);
  const along = [0];
  for (let i = 1; i < flat.length; i++)
    along.push(along[i - 1] + Math.hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1]));
  const length = along.at(-1);
  const count = Math.max(1, Math.ceil(length / STEP));
  const samples = [];
  const distances = [];
  let seg = 0;
  for (let k = 0; k <= count; k++) {
    const d = Math.min(k * STEP, length);
    while (seg < along.length - 2 && along[seg + 1] < d) seg++;
    const span = along[seg + 1] - along[seg];
    const t = span ? (d - along[seg]) / span : 0;
    const [a, b] = [coordinates[seg], coordinates[seg + 1]];
    samples.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    distances.push(d);
  }
  const at = d => {
    const k = Math.min(Math.max(0, Math.floor(d / STEP)), count - 1);
    const span = distances[k + 1] - distances[k];
    const t = span ? Math.min(1, Math.max(0, (d - distances[k]) / span)) : 0;
    const [a, b] = [samples[k], samples[k + 1]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const bearing = d => {
    const [a, b] = [at(d), at(Math.min(length, d + LOOK))];
    const dx = (b[0] - a[0]) * cosLat;
    const dy = b[1] - a[1];
    return Math.hypot(dx, dy) * METRES < 5 ? null : (Math.atan2(dx, dy) * 180) / Math.PI;
  };
  return { at, bearing, length, stops: marks.map(mark => along[mark]) };
};

export const turnToward = (from, to, share) => from + (((to - from + 540) % 360) - 180) * share;
