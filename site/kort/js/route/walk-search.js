import { edgePoints, partialEdge, sameEdgePath } from './walk-geometry.js';

const SEARCH_LIMIT_M = 12000;

class Heap {
  constructor() {
    this.keys = [];
    this.values = [];
  }
  push(key, value) {
    const { keys, values } = this;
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
    const { keys, values } = this;
    const top = values[0];
    this.lastKey = keys[0];
    const key = keys.pop();
    const value = values.pop();
    if (keys.length) this.sink(key, value);
    return top;
  }
  sink(key, value) {
    const { keys, values } = this;
    const { length } = keys;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= length) break;
      if (child + 1 < length && keys[child + 1] < keys[child]) child++;
      if (keys[child] >= key) break;
      keys[i] = keys[child];
      values[i] = values[child];
      i = child;
    }
    keys[i] = key;
    values[i] = value;
  }
  get size() {
    return this.keys.length;
  }
}

const otherEnd = ({ edgeFrom, edgeTo }, edge, node) =>
  edgeFrom[edge] === node ? edgeTo[edge] : edgeFrom[edge];

export const search = (graph, source, targets) => {
  const { nodeCount, edgeFrom, edgeTo, edgeLength, adjacency, adjacencyStart } = graph;
  const distance = new Float64Array(nodeCount).fill(Infinity);
  const via = new Int32Array(nodeCount).fill(-1);
  const done = new Uint8Array(nodeCount);
  const heap = new Heap();
  const reach = (node, cost, edge) => {
    if (cost >= distance[node]) return;
    distance[node] = cost;
    via[node] = edge;
    heap.push(cost, node);
  };
  reach(edgeFrom[source.edge], source.offset, -1);
  reach(edgeTo[source.edge], edgeLength[source.edge] - source.offset, -1);
  const wanted = new Set(targets.flatMap(({ edge }) => [edgeFrom[edge], edgeTo[edge]]));
  let remaining = wanted.size;
  while (heap.size && remaining) {
    const node = heap.pop();
    const cost = heap.lastKey;
    if (done[node]) continue;
    done[node] = 1;
    if (wanted.has(node)) remaining--;
    if (cost > SEARCH_LIMIT_M) break;
    for (let i = adjacencyStart[node]; i < adjacencyStart[node + 1]; i++) {
      const edge = adjacency[i];
      reach(otherEnd(graph, edge, node), cost + edgeLength[edge], edge);
    }
  }
  return { distance, via };
};

const bestEnd = ({ edgeFrom, edgeTo, edgeLength }, to, { distance }) => {
  const [start, end] = [edgeFrom[to.edge], edgeTo[to.edge]];
  const throughStart = distance[start] + to.offset;
  const throughEnd = distance[end] + edgeLength[to.edge] - to.offset;
  return throughEnd < throughStart
    ? { node: end, metres: throughEnd, atStart: false }
    : { node: start, metres: throughStart, atStart: true };
};

const walkBack = (graph, last, via) => {
  const nodes = [last];
  const edges = [];
  for (let node = last; via[node] >= 0;) {
    const edge = via[node];
    node = otherEnd(graph, edge, node);
    edges.push(edge);
    nodes.push(node);
  }
  return { nodes: nodes.reverse(), edges: edges.reverse() };
};

export const legBetween = (graph, from, to, tree) => {
  const access = from.access + to.access;
  const end = bestEnd(graph, to, tree);
  if (from.edge === to.edge) {
    const direct = Math.abs(from.offset - to.offset);
    if (direct <= end.metres)
      return {
        metres: direct + access,
        line: [from.origin, ...sameEdgePath(graph, from, to), to.origin],
      };
  }
  if (!Number.isFinite(end.metres)) return null;
  const { nodes, edges } = walkBack(graph, end.node, tree.via);
  const line = [from.origin, ...partialEdge(graph, from, graph.edgeTo[from.edge] === nodes[0])];
  edges.forEach((edge, i) => {
    const points = edgePoints(graph, edge);
    if (graph.edgeFrom[edge] !== nodes[i]) points.reverse();
    line.push(...points.slice(1));
  });
  const tail = partialEdge(graph, to, !end.atStart).reverse();
  line.push(...tail.slice(1), to.origin);
  return { metres: end.metres + access, line };
};
