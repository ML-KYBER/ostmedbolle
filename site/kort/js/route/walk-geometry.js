import { cellKey, cellOf } from './walk-graph.js';

const SNAP_LIMIT_M = 400;
const SNAP_RINGS = 3;
const METRES_PER_DEGREE = 111320;

const cosLatitude = lat => Math.cos((lat * Math.PI) / 180);

export const edgePoints = (graph, edge) => {
  const { edgeFrom, edgeTo, nodeLat, nodeLon, shapeStart, shapeLat, shapeLon } = graph;
  const points = [[nodeLat[edgeFrom[edge]], nodeLon[edgeFrom[edge]]]];
  for (let i = shapeStart[edge]; i < shapeStart[edge + 1]; i++)
    points.push([shapeLat[i], shapeLon[i]]);
  points.push([nodeLat[edgeTo[edge]], nodeLon[edgeTo[edge]]]);
  return points;
};

const flatDistance = (a, b, cosLat) =>
  Math.hypot((a[0] - b[0]) * METRES_PER_DEGREE, (a[1] - b[1]) * METRES_PER_DEGREE * cosLat);

const projectOnSegment = (a, b, { lat, lon }, cosLat) => {
  const ax = a[1] * cosLat;
  const ay = a[0];
  const x = lon * cosLat;
  const dx = b[1] * cosLat - ax;
  const dy = b[0] - ay;
  const span = dx * dx + dy * dy;
  const share = span ? Math.max(0, Math.min(1, ((x - ax) * dx + (lat - ay) * dy) / span)) : 0;
  return {
    share,
    distance: Math.hypot(ax + share * dx - x, ay + share * dy - lat) * METRES_PER_DEGREE,
  };
};

const distanceToEdge = (graph, edge, position, cosLat) => {
  let nearest = Infinity;
  const points = edgePoints(graph, edge);
  for (let i = 0; i < points.length - 1; i++)
    nearest = Math.min(
      nearest,
      projectOnSegment(points[i], points[i + 1], position, cosLat).distance,
    );
  return nearest;
};

const edgesWithin = (graph, { lat, lon }, ring) => {
  const row = cellOf(lat);
  const column = cellOf(lon);
  const edges = new Set();
  for (let y = row - ring; y <= row + ring; y++)
    for (let x = column - ring; x <= column + ring; x++)
      for (const edge of graph.cells.get(cellKey(y, x)) || []) edges.add(edge);
  return edges;
};

const nearestEdge = (graph, position, cosLat) => {
  for (let ring = 1; ring <= SNAP_RINGS; ring++) {
    let nearest = null;
    for (const edge of edgesWithin(graph, position, ring)) {
      const distance = distanceToEdge(graph, edge, position, cosLat);
      if (distance < (nearest?.distance ?? Infinity)) nearest = { edge, distance };
    }
    if (nearest) return nearest;
  }
  return null;
};

export const snap = (graph, position) => {
  const { lat, lon } = position;
  const cosLat = cosLatitude(lat);
  const nearest = nearestEdge(graph, position, cosLat);
  if (!nearest || nearest.distance > SNAP_LIMIT_M) return null;
  const points = edgePoints(graph, nearest.edge);
  let walked = 0;
  let best = null;
  for (let i = 0; i < points.length - 1; i++) {
    const length = flatDistance(points[i], points[i + 1], cosLat);
    const hit = projectOnSegment(points[i], points[i + 1], position, cosLat);
    if (!best || hit.distance < best.distance)
      best = { ...hit, segment: i, before: walked, length };
    walked += length;
  }
  const along = best.before + best.share * best.length;
  const ratio = walked ? graph.edgeLength[nearest.edge] / walked : 1;
  const [a, b] = [points[best.segment], points[best.segment + 1]];
  return {
    edge: nearest.edge,
    offset: along * ratio,
    shapeOffset: along,
    access: best.distance,
    point: [a[0] + (b[0] - a[0]) * best.share, a[1] + (b[1] - a[1]) * best.share],
    origin: [lat, lon],
  };
};

const measuredPoints = (graph, snapped) => {
  const points = edgePoints(graph, snapped.edge);
  const cosLat = cosLatitude(snapped.point[0]);
  const along = [0];
  for (let i = 0; i < points.length - 1; i++)
    along.push(along[i] + flatDistance(points[i], points[i + 1], cosLat));
  return { points, along };
};

export const partialEdge = (graph, snapped, towardsEnd) => {
  const { points, along } = measuredPoints(graph, snapped);
  const rest = towardsEnd
    ? points.filter((_, i) => along[i] > snapped.shapeOffset)
    : points.filter((_, i) => along[i] < snapped.shapeOffset).reverse();
  return [snapped.point, ...rest];
};

export const sameEdgePath = (graph, from, to) => {
  const { points, along } = measuredPoints(graph, from);
  const low = Math.min(from.shapeOffset, to.shapeOffset);
  const high = Math.max(from.shapeOffset, to.shapeOffset);
  const between = points.filter((_, i) => along[i] > low && along[i] < high);
  if (to.shapeOffset < from.shapeOffset) between.reverse();
  return [from.point, ...between, to.point];
};
