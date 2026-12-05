import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const studioDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(studioDir);
const { steder } = await import(path.join(root, 'coming-soon/kort/steder.js'));
const { stationer } = await import(path.join(root, 'coming-soon/kort/stationer.js'));
const raw = JSON.parse(fs.readFileSync(path.join(root, 'kort/stationer.json'), 'utf8'));

const ORDER = 'MSLT';
const TURIST = new Set(['node/7922151152']);
const DK = [
  [8.0, 54.55, 12.8, 57.8],
  [12.8, 55.3, 13.6, 56.3],
];
const CPH = [12.3, 55.55, 12.72, 55.85];
const REACH = 1200;

const inside = (box, lon, lat) => box[0] <= lon && lon <= box[2] && box[1] <= lat && lat <= box[3];

function distance(a, b) {
  const middle = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  return Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(middle));
}

function mode(s) {
  if (
    TURIST.has(s.osm) ||
    s.usage === 'tourism' ||
    s.tourism ||
    s.historic ||
    s['railway:preserved'] === 'yes'
  )
    return null;
  const rw = s.railway;
  const st = s.station;
  const stops = ['station', 'halt', 'tram_stop', 'stop'];
  const kinds = ['subway', 'train', 'light_rail'];
  if (!stops.includes(rw) && (rw || !kinds.some(k => s[k] === 'yes'))) return null;
  if (st === 'subway' || s.subway === 'yes') return 'M';
  if (st === 'train' || s.train === 'yes') return 'T';
  const light = st === 'light_rail' || s.light_rail === 'yes';
  const tram = st === 'tram' || s.tram === 'yes' || rw === 'tram_stop';
  if ((light || tram) && DK.some(box => inside(box, s.lon, s.lat)))
    return s.letbane || !inside(CPH, s.lon, s.lat) ? 'L' : 'S';
  if (light) return 'S';
  return tram ? null : 'T';
}

function same(a, b, d) {
  a = a.toLowerCase();
  b = b.toLowerCase();
  return (a === b && d < 500) || ((a.startsWith(b + ' ') || b.startsWith(a + ' ')) && d < 300);
}

function groupStations() {
  const points = [];
  for (const s of raw) {
    const m = mode(s);
    if (m)
      points.push({
        ...s,
        m,
        n: s.name.trim().replace(/\s+(st\.?|station)$/i, ''),
      });
  }
  points.sort((a, b) => ORDER.indexOf(a.m) - ORDER.indexOf(b.m));
  const groups = [];
  for (const p of points) {
    const group = groups.find(g => same(g.navn, p.n, Math.min(...g.pts.map(q => distance(p, q)))));
    if (group) group.pts.push(p);
    else groups.push({ navn: p.n, pts: [p] });
  }
  for (const g of groups) g.typer = [...ORDER].filter(m => g.pts.some(q => q.m === m)).join('');
  return groups;
}

const groups = groupStations();
const withPoints = stationer.map(entry => {
  const group = groups.find(
    g =>
      g.navn === entry.navn &&
      g.typer === entry.typer &&
      g.pts[0].lat === entry.lat &&
      g.pts[0].lon === entry.lon,
  );
  if (!group) throw new Error(`station ${entry.navn} not found in kort/stationer.json`);
  return { ...entry, punkter: group.pts.map(q => [q.lat, q.lon]) };
});

function nearest(place) {
  let best = null;
  withPoints.forEach((station, index) => {
    for (const [lat, lon] of station.punkter) {
      const d = distance(place, { lat, lon });
      if (best === null || d < best.d) best = { d, index };
    }
  });
  return best !== null && best.d <= REACH ? [best.index, Math.round(best.d)] : undefined;
}

const wrong = steder.filter(p => JSON.stringify(nearest(p)) !== JSON.stringify(p.st));
if (wrong.length > 0) {
  console.error(`station rule differs for ${wrong.length} places: ${wrong[0].navn}`);
  process.exit(1);
}

const places = steder.map(p => {
  const out = { navn: p.navn, slug: p.slug, by: p.by, lat: p.lat, lon: p.lon, bun: p.bun };
  for (const key of ['t', 'web', 'menu', 'lukket']) if (p[key] !== undefined) out[key] = p[key];
  out.besog = p.besog;
  return out;
});

fs.writeFileSync(path.join(studioDir, 'app/stations.json'), JSON.stringify(withPoints) + '\n');
process.stdout.write(JSON.stringify({ v: 1, steder: places, stationer: withPoints }) + '\n');
