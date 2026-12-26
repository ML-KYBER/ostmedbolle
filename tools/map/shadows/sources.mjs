import { spawn, execFileSync } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ORIGIN } from './geo.mjs';
import { readShared, writeArray } from './files.mjs';

const PORTAL = 'https://admin.opendata.dk/dataset';
const COPENHAGEN = `${PORTAL}/8c959621-3b99-4f22-a7e1-249204c330af/resource/9c22412f-012a-43c7-ac1b-94130a53ab99/download/soldata3dkoebenhavn.zip`;
const FREDERIKSBERG = {
  nordvest: '1ec55d03-f756-4c7f-8fe0-b8d1a0b29175/download/nordvest.dwg',
  nordost: '92404c57-7e85-4a74-b9e4-7aa2c0b8d347/download/samlet-nord_og_east.dwg',
  sydvest: 'ac353f78-b992-4c7d-9790-c73a0fbfb562/download/sydvest.dwg',
  sydost: '525784b1-a2b6-4003-8c16-f55dfea0e59f/download/sydost.dwg',
  centrum: '13557622-4613-4e56-83d8-5d967814ba5e/download/solbjerg.dwg',
};
const SYSTEM_34 = {
  anchor: [-74823, 141137],
  local: [6565.65, 16369.97],
  turn: 0.0196533,
  scale: 1.0002,
};
const COORDINATES = Buffer.from('"coordinates":[[[');
const CHUNK = 32 << 20;

const download = async (url, file) => {
  if (existsSync(file)) return;
  console.log('fetching', url);
  const response = await fetch(url, { headers: { 'User-Agent': 'bollekort-build/1.0' } });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
};

class Triangles {
  data = new Float32Array(9 << 24);
  length = 0;
  add(a, b, c) {
    if (this.length + 9 > this.data.length) {
      const larger = new Float32Array(this.data.length * 2);
      larger.set(this.data);
      this.data = larger;
    }
    for (const corner of [a, b, c]) for (const value of corner) this.data[this.length++] = value;
  }
  addFace(corners) {
    for (let i = 1; i < corners.length - 1; i++) this.add(corners[0], corners[i], corners[i + 1]);
  }
}

const readNumber = (buffer, at, out) => {
  let position = at;
  let value = 0;
  let scale = 0;
  let byte = buffer[position];
  const negative = byte === 45;
  if (negative) byte = buffer[++position];
  for (; ; byte = buffer[++position]) {
    if (byte >= 48 && byte <= 57) {
      value = value * 10 + byte - 48;
      scale *= 10;
    } else if (byte === 46) scale = 1;
    else break;
  }
  if (byte !== 44 && byte !== 93) throw new Error(`unexpected number at ${at}`);
  out.value = (negative ? -value : value) / (scale || 1);
  return position;
};

const readPolygons = (buffer, isLast, onPolygon) => {
  const number = { value: 0 };
  let position = 0;
  for (;;) {
    const start = buffer.indexOf(COORDINATES, position);
    if (start < 0) return Math.max(position, buffer.length - COORDINATES.length);
    const end = buffer.indexOf(']]', start);
    if (end < 0) return isLast ? buffer.length : start;
    const corners = [];
    let at = start + COORDINATES.length;
    while (at < end) {
      const corner = [];
      for (let axis = 0; axis < 3; axis++) {
        at = readNumber(buffer, at, number) + 1;
        corner.push(number.value);
      }
      corners.push(corner);
      at += 2;
    }
    corners.pop();
    onPolygon(corners);
    position = end;
  }
};

const readCopenhagen = async (zip, triangles) => {
  const unzip = spawn('unzip', ['-p', zip], { stdio: ['ignore', 'pipe', 'inherit'] });
  const addPolygon = corners =>
    triangles.addFace(corners.map(([e, n, z]) => [e - ORIGIN.east, n - ORIGIN.north, z]));
  let parts = [];
  let size = 0;
  let rest = Buffer.alloc(0);
  const read = isLast => {
    const buffer = Buffer.concat([rest, ...parts]);
    rest = Buffer.from(buffer.subarray(readPolygons(buffer, isLast, addPolygon)));
    parts = [];
    size = 0;
  };
  for await (const part of unzip.stdout) {
    parts.push(part);
    size += part.length;
    if (size > CHUNK) read(false);
  }
  read(true);
};

const fromSystem34 = ([east, north, z]) => {
  const x = (east - SYSTEM_34.anchor[0]) * SYSTEM_34.scale;
  const y = (north - SYSTEM_34.anchor[1]) * SYSTEM_34.scale;
  const cos = Math.cos(SYSTEM_34.turn);
  const sin = Math.sin(SYSTEM_34.turn);
  return [cos * x - sin * y + SYSTEM_34.local[0], sin * x + cos * y + SYSTEM_34.local[1], z];
};

const withoutRepeats = corners =>
  corners.filter((corner, i) =>
    corner.some((value, axis) => Math.abs(value - corners.at(i - 1)[axis]) > 1e-4),
  );

const readDrawing = async (file, onFace) => {
  let code = null;
  let entity = null;
  let polyline = null;
  const finish = () => {
    if (!entity) return;
    const { type } = entity;
    if (type === '3DFACE')
      onFace(
        withoutRepeats([0, 1, 2, 3].map(i => [entity[10 + i], entity[20 + i], entity[30 + i]])),
      );
    else if (type === 'POLYLINE') polyline = { isMesh: entity[70] & 64, corners: [], faces: [] };
    else if (type === 'VERTEX' && polyline) {
      if (polyline.isMesh && entity[70] & 128 && !(entity[70] & 64))
        polyline.faces.push(
          [71, 72, 73, 74].map(key => Math.abs(entity[key] ?? 0)).filter(Boolean),
        );
      else polyline.corners.push([entity[10], entity[20], entity[30] ?? 0]);
    } else if (type === 'SEQEND' && polyline) {
      const { corners, faces, isMesh } = polyline;
      if (isMesh) for (const face of faces) onFace(face.map(index => corners[index - 1]));
      else onFace(withoutRepeats(corners));
      polyline = null;
    }
    entity = null;
  };
  const lines = createInterface({ input: createReadStream(file, 'latin1'), crlfDelay: Infinity });
  for await (const line of lines) {
    if (code === null) {
      code = parseInt(line, 10);
      continue;
    }
    if (code === 0) {
      finish();
      entity = { type: line.trim() };
    } else if (entity && ((code >= 10 && code < 40) || (code >= 70 && code < 75)))
      entity[code] ??= +line;
    code = null;
  }
  finish();
};

const readFrederiksberg = async (file, triangles) => {
  const seen = new Set();
  await readDrawing(file, corners => {
    if (corners.length < 3) return;
    const key = corners
      .map(corner => corner.map(value => value.toFixed(2)).join())
      .sort()
      .join(';');
    if (seen.has(key)) return;
    seen.add(key);
    triangles.addFace(corners.map(fromSystem34));
  });
};

export const loadTriangles = async folder => {
  mkdirSync(folder, { recursive: true });
  const cache = `${folder}/triangles.f32`;
  if (existsSync(cache) && statSync(cache).size) return readShared(cache, Float32Array);
  const zip = `${folder}/soldata3dkoebenhavn.zip`;
  const triangles = new Triangles();
  await download(COPENHAGEN, zip);
  await readCopenhagen(zip, triangles);
  console.log('Copenhagen:', triangles.length / 9, 'triangles');
  for (const [name, path] of Object.entries(FREDERIKSBERG)) {
    const drawing = `${folder}/${name}.dwg`;
    const exchange = `${folder}/${name}.dxf`;
    await download(`${PORTAL}/0461ae3e-f25e-49df-8fcf-aa10625469b2/resource/${path}`, drawing);
    if (!existsSync(exchange)) execFileSync('dwg2dxf', ['-v0', '-y', '-o', exchange, drawing]);
    await readFrederiksberg(exchange, triangles);
  }
  console.log('with Frederiksberg:', triangles.length / 9, 'triangles');
  const all = triangles.data.slice(0, triangles.length);
  writeArray(cache, all);
  return all;
};
