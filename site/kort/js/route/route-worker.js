import { readGraph } from './walk-graph.js';
import { snap } from './walk-geometry.js';
import { legBetween, search } from './walk-search.js';

const GRAPH_URL = '/kort/gang.bin?v=1';

let graph = null;
let loading = null;

const roundDegrees = degrees => Math.round(degrees * 1e6) / 1e6;

const emptyTable = size => Array.from({ length: size }, () => new Array(size).fill(null));

const routeAll = points => {
  const snapped = points.map(point => snap(graph, point));
  const size = points.length;
  const metres = emptyTable(size);
  const lines = emptyTable(size);
  for (let i = 0; i < size; i++) {
    if (!snapped[i]) continue;
    const targets = snapped.filter((target, j) => target && j !== i);
    const tree = search(graph, snapped[i], targets);
    for (let j = 0; j < size; j++) {
      if (j === i) {
        metres[i][j] = 0;
        continue;
      }
      const leg = snapped[j] && legBetween(graph, snapped[i], snapped[j], tree);
      if (!leg) continue;
      metres[i][j] = Math.round(leg.metres);
      lines[i][j] = leg.line.map(([lat, lon]) => [roundDegrees(lon), roundDegrees(lat)]);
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
