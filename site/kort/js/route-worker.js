const GRAPH_URL = '/kort/gang.bin?v=1';
const CELL = 0.002;
const SNAP_LIMIT_M = 400;
const SEARCH_LIMIT_M = 12000;
const METRES_PER_DEGREE = 111320;

let graph = null;
let loading = null;

const readGraph = buffer => {
  const bytes = new Uint8Array(buffer);
  let at = 4;
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'BMOG') throw new Error('gang.bin');
  const unsigned = () => {
    let value = 0,
      shift = 0,
      byte;
    do {
      byte = bytes[at++];
      value += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    return value;
  };
  const signed = () => {
    const value = unsigned();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  const version = unsigned();
  if (version !== 1) throw new Error('gang.bin version');
  const scale = unsigned();
  const nodeCount = unsigned();
  const edgeCount = unsigned();
  const nodeLat = new Float64Array(nodeCount);
  const nodeLon = new Float64Array(nodeCount);
  let lat = 0,
    lon = 0;
  for (let i = 0; i < nodeCount; i++) {
    lat += signed();
    lon += signed();
    nodeLat[i] = lat / scale;
    nodeLon[i] = lon / scale;
  }
  const edgeFrom = new Int32Array(edgeCount);
  const edgeTo = new Int32Array(edgeCount);
  const edgeLength = new Float64Array(edgeCount);
  const shapeStart = new Int32Array(edgeCount + 1);
  const shapeLat = [];
  const shapeLon = [];
  let from = 0;
  for (let e = 0; e < edgeCount; e++) {
    from += unsigned();
    const to = from + signed();
    edgeFrom[e] = from;
    edgeTo[e] = to;
    edgeLength[e] = unsigned() / 10;
    const points = unsigned();
    shapeStart[e] = shapeLat.length;
    let y = Math.round(nodeLat[from] * scale),
      x = Math.round(nodeLon[from] * scale);
    for (let p = 0; p < points; p++) {
      y += signed();
      x += signed();
      shapeLat.push(y / scale);
      shapeLon.push(x / scale);
    }
  }
  shapeStart[edgeCount] = shapeLat.length;
  const degree = new Int32Array(nodeCount + 1);
  for (let e = 0; e < edgeCount; e++) {
    degree[edgeFrom[e] + 1]++;
    degree[edgeTo[e] + 1]++;
  }
  for (let i = 0; i < nodeCount; i++) degree[i + 1] += degree[i];
  const adjacency = new Int32Array(edgeCount * 2);
  const fill = degree.slice(0, nodeCount);
  for (let e = 0; e < edgeCount; e++) {
    adjacency[fill[edgeFrom[e]]++] = e;
    adjacency[fill[edgeTo[e]]++] = e;
  }
  return {
    nodeCount,
    edgeCount,
    nodeLat,
    nodeLon,
    edgeFrom,
    edgeTo,
    edgeLength,
    shapeStart,
    shapeLat: Float64Array.from(shapeLat),
    shapeLon: Float64Array.from(shapeLon),
    adjacencyStart: degree,
    adjacency,
    cells: buildCells(nodeCount, edgeCount, nodeLat, nodeLon, edgeFrom, edgeTo),
  };
};

function buildCells(nodeCount, edgeCount, nodeLat, nodeLon, edgeFrom, edgeTo) {
  const cells = new Map();
  for (let e = 0; e < edgeCount; e++) {
    const a = edgeFrom[e],
      b = edgeTo[e];
    const south = Math.floor(Math.min(nodeLat[a], nodeLat[b]) / CELL),
      north = Math.floor(Math.max(nodeLat[a], nodeLat[b]) / CELL),
      west = Math.floor(Math.min(nodeLon[a], nodeLon[b]) / CELL),
      east = Math.floor(Math.max(nodeLon[a], nodeLon[b]) / CELL);
    for (let y = south; y <= north; y++)
      for (let x = west; x <= east; x++) {
        const key = y * 100000 + x;
        const list = cells.get(key);
        if (list) list.push(e);
        else cells.set(key, [e]);
      }
  }
  return cells;
}

const edgePoints = e => {
  const g = graph;
  const points = [[g.nodeLat[g.edgeFrom[e]], g.nodeLon[g.edgeFrom[e]]]];
  for (let p = g.shapeStart[e]; p < g.shapeStart[e + 1]; p++)
    points.push([g.shapeLat[p], g.shapeLon[p]]);
  points.push([g.nodeLat[g.edgeTo[e]], g.nodeLon[g.edgeTo[e]]]);
  return points;
};

const flatDistance = (a, b, cosLat) =>
  Math.hypot((a[0] - b[0]) * METRES_PER_DEGREE, (a[1] - b[1]) * METRES_PER_DEGREE * cosLat);

const edgeBoxDistance = (e, lat, lon, cosLat) => {
  let best = Infinity;
  const points = edgePoints(e);
  for (let i = 0; i < points.length - 1; i++)
    best = Math.min(best, projectOnSegment(points[i], points[i + 1], lat, lon, cosLat).distance);
  return best;
};

function projectOnSegment(a, b, lat, lon, cosLat) {
  const ax = a[1] * cosLat,
    ay = a[0],
    bx = b[1] * cosLat,
    by = b[0],
    px = lon * cosLat,
    py = lat;
  const dx = bx - ax,
    dy = by - ay,
    span = dx * dx + dy * dy;
  const t = span ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / span)) : 0;
  return {
    t,
    distance: Math.hypot(ax + t * dx - px, ay + t * dy - py) * METRES_PER_DEGREE,
  };
}

const snap = ({ lat, lon }) => {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const row = Math.floor(lat / CELL),
    column = Math.floor(lon / CELL);
  let bestEdge = -1,
    bestDistance = Infinity;
  for (let ring = 1; ring <= 3 && bestEdge < 0; ring++) {
    const seen = new Set();
    for (let y = row - ring; y <= row + ring; y++)
      for (let x = column - ring; x <= column + ring; x++)
        for (const e of graph.cells.get(y * 100000 + x) || []) {
          if (seen.has(e)) continue;
          seen.add(e);
          const distance = edgeBoxDistance(e, lat, lon, cosLat);
          if (distance < bestDistance) {
            bestDistance = distance;
            bestEdge = e;
          }
        }
  }
  if (bestEdge < 0 || bestDistance > SNAP_LIMIT_M) return null;
  const points = edgePoints(bestEdge);
  let walked = 0,
    total = 0,
    best = null;
  for (let i = 0; i < points.length - 1; i++) {
    const length = flatDistance(points[i], points[i + 1], cosLat);
    const hit = projectOnSegment(points[i], points[i + 1], lat, lon, cosLat);
    if (!best || hit.distance < best.distance)
      best = { ...hit, segment: i, before: walked, length };
    walked += length;
  }
  total = walked;
  const along = best.before + best.t * best.length;
  const ratio = total ? graph.edgeLength[bestEdge] / total : 1;
  const a = points[best.segment],
    b = points[best.segment + 1];
  return {
    edge: bestEdge,
    offset: along * ratio,
    shapeOffset: along,
    shapeLength: total,
    access: best.distance,
    point: [a[0] + (b[0] - a[0]) * best.t, a[1] + (b[1] - a[1]) * best.t],
    origin: [lat, lon],
  };
};

class Heap {
  constructor() {
    this.keys = [];
    this.values = [];
  }
  push(key, value) {
    const keys = this.keys,
      values = this.values;
    let i = keys.length;
    keys.push(key);
    values.push(value);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (keys[parent] <= key) break;
      keys[i] = keys[parent];
      values[i] = values[parent];
      i = parent;
    }
    keys[i] = key;
    values[i] = value;
  }
  pop() {
    const keys = this.keys,
      values = this.values;
    const top = values[0],
      topKey = keys[0];
    const lastKey = keys.pop(),
      lastValue = values.pop();
    if (keys.length) {
      let i = 0;
      const n = keys.length;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= n) break;
        if (child + 1 < n && keys[child + 1] < keys[child]) child++;
        if (keys[child] >= lastKey) break;
        keys[i] = keys[child];
        values[i] = values[child];
        i = child;
      }
      keys[i] = lastKey;
      values[i] = lastValue;
    }
    this.lastKey = topKey;
    return top;
  }
  get size() {
    return this.keys.length;
  }
}

const search = (source, targets) => {
  const g = graph;
  const distance = new Float64Array(g.nodeCount).fill(Infinity);
  const via = new Int32Array(g.nodeCount).fill(-1);
  const done = new Uint8Array(g.nodeCount);
  const heap = new Heap();
  const sourceEdge = source.edge;
  const start = [
    [g.edgeFrom[sourceEdge], source.offset],
    [g.edgeTo[sourceEdge], g.edgeLength[sourceEdge] - source.offset],
  ];
  for (const [node, cost] of start)
    if (cost < distance[node]) {
      distance[node] = cost;
      heap.push(cost, node);
    }
  const wanted = new Set();
  for (const target of targets) {
    wanted.add(g.edgeFrom[target.edge]);
    wanted.add(g.edgeTo[target.edge]);
  }
  let remaining = wanted.size;
  while (heap.size && remaining) {
    const node = heap.pop();
    const cost = heap.lastKey;
    if (done[node]) continue;
    done[node] = 1;
    if (wanted.has(node)) remaining--;
    if (cost > SEARCH_LIMIT_M) break;
    for (let k = g.adjacencyStart[node]; k < g.adjacencyStart[node + 1]; k++) {
      const e = g.adjacency[k];
      const next = g.edgeFrom[e] === node ? g.edgeTo[e] : g.edgeFrom[e];
      const total = cost + g.edgeLength[e];
      if (total < distance[next]) {
        distance[next] = total;
        via[next] = e;
        heap.push(total, next);
      }
    }
  }
  return { distance, via };
};

const partialEdge = (snapped, towardsEnd) => {
  const points = edgePoints(snapped.edge);
  const cosLat = Math.cos((snapped.point[0] * Math.PI) / 180);
  const result = [snapped.point];
  let walked = 0;
  const cumulative = [0];
  for (let i = 0; i < points.length - 1; i++) {
    walked += flatDistance(points[i], points[i + 1], cosLat);
    cumulative.push(walked);
  }
  if (towardsEnd) {
    for (let i = 0; i < points.length; i++)
      if (cumulative[i] > snapped.shapeOffset) result.push(points[i]);
  } else {
    for (let i = points.length - 1; i >= 0; i--)
      if (cumulative[i] < snapped.shapeOffset) result.push(points[i]);
  }
  return result;
};

const sameEdgePath = (from, to) => {
  const points = edgePoints(from.edge);
  const cosLat = Math.cos((from.point[0] * Math.PI) / 180);
  const cumulative = [0];
  for (let i = 0; i < points.length - 1; i++)
    cumulative.push(cumulative[i] + flatDistance(points[i], points[i + 1], cosLat));
  const forward = to.shapeOffset >= from.shapeOffset;
  const low = Math.min(from.shapeOffset, to.shapeOffset),
    high = Math.max(from.shapeOffset, to.shapeOffset);
  const inner = points.filter((_, i) => cumulative[i] > low && cumulative[i] < high);
  return [from.point, ...(forward ? inner : inner.reverse()), to.point];
};

const legBetween = (from, to, tree) => {
  const g = graph;
  const access = from.access + to.access;
  let best = Infinity,
    endNode = -1,
    endTowardsStart = false;
  const a = g.edgeFrom[to.edge],
    b = g.edgeTo[to.edge];
  if (tree.distance[a] + to.offset < best) {
    best = tree.distance[a] + to.offset;
    endNode = a;
    endTowardsStart = true;
  }
  if (tree.distance[b] + g.edgeLength[to.edge] - to.offset < best) {
    best = tree.distance[b] + g.edgeLength[to.edge] - to.offset;
    endNode = b;
    endTowardsStart = false;
  }
  if (from.edge === to.edge) {
    const direct = Math.abs(from.offset - to.offset);
    if (direct <= best)
      return { metres: direct + access, line: [from.origin, ...sameEdgePath(from, to), to.origin] };
  }
  if (!Number.isFinite(best)) return null;
  const nodes = [endNode];
  const edges = [];
  let node = endNode;
  while (tree.via[node] >= 0) {
    const e = tree.via[node];
    edges.push(e);
    node = g.edgeFrom[e] === node ? g.edgeTo[e] : g.edgeFrom[e];
    nodes.push(node);
  }
  nodes.reverse();
  edges.reverse();
  const startNode = nodes[0];
  const line = [from.origin, ...partialEdge(from, g.edgeTo[from.edge] === startNode)];
  for (let i = 0; i < edges.length; i++) {
    const points = edgePoints(edges[i]);
    if (g.edgeFrom[edges[i]] !== nodes[i]) points.reverse();
    line.push(...points.slice(1));
  }
  const tail = partialEdge(to, !endTowardsStart).reverse();
  line.push(...tail.slice(1), to.origin);
  return { metres: best + access, line };
};

const routeAll = points => {
  const snapped = points.map(snap);
  const size = points.length;
  const metres = Array.from({ length: size }, () => new Array(size).fill(null));
  const lines = Array.from({ length: size }, () => new Array(size).fill(null));
  for (let i = 0; i < size; i++) {
    if (!snapped[i]) continue;
    const targets = snapped.filter((s, j) => s && j !== i);
    const tree = search(snapped[i], targets);
    for (let j = 0; j < size; j++) {
      if (j === i) {
        metres[i][j] = 0;
        continue;
      }
      if (!snapped[j]) continue;
      const leg = legBetween(snapped[i], snapped[j], tree);
      if (!leg) continue;
      metres[i][j] = Math.round(leg.metres);
      lines[i][j] = leg.line.map(([lat, lon]) => [
        Math.round(lon * 1e6) / 1e6,
        Math.round(lat * 1e6) / 1e6,
      ]);
    }
  }
  return { metres, lines, reachable: snapped.map(Boolean) };
};

const load = () =>
  (loading ??= fetch(GRAPH_URL)
    .then(response => {
      if (!response.ok) throw new Error(`gang.bin ${response.status}`);
      return response.arrayBuffer();
    })
    .then(buffer => {
      graph = readGraph(buffer);
    }));

self.onmessage = async ({ data }) => {
  try {
    await load();
    if (data.type === 'route') self.postMessage({ id: data.id, ...routeAll(data.points) });
    else self.postMessage({ id: data.id, ready: true });
  } catch (error) {
    loading = null;
    self.postMessage({ id: data.id, error: String(error?.message || error) });
  }
};
