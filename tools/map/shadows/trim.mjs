import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { BOX } from './geo.mjs';

const THREADS = Math.max(1, availableParallelism() - 4);
const BLOCK = 400;
const BLOCK_COLUMNS = Math.ceil(BOX.width / BLOCK);
const BLOCKS = BLOCK_COLUMNS * Math.ceil(BOX.height / BLOCK);

const share = values => {
  const shared = new values.constructor(new SharedArrayBuffer(values.byteLength));
  shared.set(values);
  return shared;
};

const runWorkers = workerData =>
  Promise.all(
    Array.from(
      { length: THREADS },
      () =>
        new Promise((resolve, reject) => {
          const worker = new Worker(new URL('trim-worker.mjs', import.meta.url), {
            workerData,
          });
          worker.on('error', reject);
          worker.on('exit', resolve);
        }),
    ),
  );

const pickKept = (edges, kept) => {
  const picked = [];
  for (let i = 0; i < kept.length; i++)
    if (kept[i]) for (let k = 0; k < 6; k++) picked.push(edges[i * 6 + k]);
  return Float64Array.from(picked);
};

const newTurn = () => new Int32Array(new SharedArrayBuffer(4));

export const keepReaching = async (edges, heights) => {
  const shared = share(edges);
  const kept = new Uint8Array(new SharedArrayBuffer(edges.length / 6));
  await runWorkers({ task: 'reaching', edges: shared, heights, kept, turn: newTurn() });
  return pickKept(edges, kept);
};

const sortIntoBlocks = edges => {
  const count = edges.length / 6;
  const blocks = new Uint32Array(count);
  const lengths = new Float32Array(count);
  const starts = new Uint32Array(BLOCKS + 1);
  for (let i = 0; i < count; i++) {
    const [ax, ay, , bx, by] = edges.subarray(i * 6, i * 6 + 5);
    lengths[i] = Math.hypot(bx - ax, by - ay);
    blocks[i] =
      Math.floor(((ay + by) / 2 - BOX.y) / BLOCK) * BLOCK_COLUMNS +
      Math.floor(((ax + bx) / 2 - BOX.x) / BLOCK);
    starts[blocks[i] + 1]++;
  }
  for (let block = 0; block < BLOCKS; block++) starts[block + 1] += starts[block];
  const order = new Uint32Array(count).map((_, i) => i);
  order.sort((a, b) => blocks[a] - blocks[b] || lengths[b] - lengths[a]);
  return { order: share(order), starts: share(starts) };
};

export const dropCovered = async (edges, heights) => {
  const shared = share(edges);
  const kept = new Uint8Array(new SharedArrayBuffer(edges.length / 6));
  const covered = new Uint16Array(new SharedArrayBuffer(heights.byteLength));
  const { order, starts } = sortIntoBlocks(edges);
  for (const phase of [0, 1, 2, 3])
    await runWorkers({
      task: 'covered',
      edges: shared,
      heights,
      kept,
      covered,
      order,
      starts,
      blockColumns: BLOCK_COLUMNS,
      phase,
      turn: newTurn(),
    });
  return pickKept(edges, kept);
};
