import fs from 'node:fs';
import path from 'node:path';

const studioDir = import.meta.dirname;
const root = path.dirname(studioDir);
const { steder } = await import(path.join(root, 'site/kort/steder.js'));
const { stationer } = await import(path.join(root, 'site/kort/stationer.js'));
const raw = JSON.parse(fs.readFileSync(path.join(root, 'tools/kort/stationer.json'), 'utf8'));

const ORDER = 'MSLT';
const TOURIST_STOPS = new Set(['node/7922151152']);
const RAILWAY_STOPS = ['station', 'halt', 'tram_stop', 'stop'];
const KINDS = ['subway', 'train', 'light_rail'];
const DENMARK = [
  [8.0, 54.55, 12.8, 57.8],
  [12.8, 55.3, 13.6, 56.3],
];
const COPENHAGEN = [12.3, 55.55, 12.72, 55.85];
const REACH = 1200;

const inside = (box, lon, lat) => box[0] <= lon && lon <= box[2] && box[1] <= lat && lat <= box[3];

function distance(a, b) {
  const middle = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  return Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(middle));
}

const runs = (stop, kind) => stop.station === kind || stop[kind] === 'yes';

function isTourist(stop) {
  return (
    TOURIST_STOPS.has(stop.osm) ||
    stop.usage === 'tourism' ||
    Boolean(stop.tourism || stop.historic) ||
    stop['railway:preserved'] === 'yes'
  );
}

function isPassengerStop(stop) {
  if (stop.railway) return RAILWAY_STOPS.includes(stop.railway);
  return KINDS.some(kind => stop[kind] === 'yes');
}

function typeOf(stop) {
  if (isTourist(stop) || !isPassengerStop(stop)) return null;
  if (runs(stop, 'subway')) return 'M';
  if (runs(stop, 'train')) return 'T';
  const light = runs(stop, 'light_rail');
  const tram = runs(stop, 'tram') || stop.railway === 'tram_stop';
  const danish = DENMARK.some(box => inside(box, stop.lon, stop.lat));
  if ((light || tram) && danish) {
    return stop.letbane || !inside(COPENHAGEN, stop.lon, stop.lat) ? 'L' : 'S';
  }
  if (light) return 'S';
  return tram ? null : 'T';
}

function sameStation(name, otherName, metres) {
  const a = name.toLowerCase();
  const b = otherName.toLowerCase();
  if (a === b) return metres < 500;
  return (a.startsWith(`${b} `) || b.startsWith(`${a} `)) && metres < 300;
}

function groupStations() {
  const points = [];
  for (const stop of raw) {
    const type = typeOf(stop);
    if (type)
      points.push({ ...stop, type, name: stop.name.trim().replace(/\s+(st\.?|station)$/i, '') });
  }
  points.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
  const groups = [];
  for (const point of points) {
    const near = group => Math.min(...group.points.map(other => distance(point, other)));
    const group = groups.find(item => sameStation(item.name, point.name, near(item)));
    if (group) group.points.push(point);
    else groups.push({ name: point.name, points: [point] });
  }
  for (const group of groups) {
    group.types = [...ORDER]
      .filter(type => group.points.some(point => point.type === type))
      .join('');
  }
  return groups;
}

const groups = groupStations();
const withPoints = stationer.map(entry => {
  const group = groups.find(
    ({ name, types, points: [first] }) =>
      name === entry.navn &&
      types === entry.typer &&
      first.lat === entry.lat &&
      first.lon === entry.lon,
  );
  if (!group) throw new Error(`station ${entry.navn} not found in tools/kort/stationer.json`);
  return { ...entry, punkter: group.points.map(point => [point.lat, point.lon]) };
});

function nearest(place) {
  let best = null;
  withPoints.forEach((station, index) => {
    for (const [lat, lon] of station.punkter) {
      const metres = distance(place, { lat, lon });
      if (best === null || metres < best.metres) best = { metres, index };
    }
  });
  return best !== null && best.metres <= REACH ? [best.index, Math.round(best.metres)] : undefined;
}

const wrong = steder.filter(place => JSON.stringify(nearest(place)) !== JSON.stringify(place.st));
if (wrong.length > 0) {
  console.error(`station rule differs for ${wrong.length} places: ${wrong[0].navn}`);
  process.exit(1);
}

const places = steder.map(({ navn, slug, by, lat, lon, bun, besog, ...place }) => {
  const out = { navn, slug, by, lat, lon, bun };
  for (const key of ['t', 'web', 'menu', 'lukket']) {
    if (place[key] !== undefined) out[key] = place[key];
  }
  out.besog = besog;
  return out;
});

fs.writeFileSync(path.join(studioDir, 'app/stations.json'), JSON.stringify(withPoints) + '\n');
process.stdout.write(JSON.stringify({ v: 1, steder: places, stationer: withPoints }) + '\n');
