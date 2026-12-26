import { readTile } from '../map/tile-archive.js';
import { decodeEdges } from './shade-edges.js';

const SHADE_TILES = 'tiles/skygge.pmtiles?v=1';
const ZOOM = 15;
const MOST_LOADING = 6;
const MOST_KEPT = 120;
const RETRY_AFTER = 4000;
const OVERHANG = 0.15;

export const TILES_ACROSS = 2 ** ZOOM;
export const TILE_EXTENT = 4096;

const sweepShare = (low, high, from, to, shift) => {
  if (!shift) return low <= to && high >= from ? [0, 1] : [1, 0];
  const enter = (from - high) / shift;
  const leave = (to - low) / shift;
  return [Math.max(0, Math.min(enter, leave)), Math.min(1, Math.max(enter, leave))];
};

export const shadowReaches = ({ column, row }, view, [east, south]) => {
  const across = sweepShare(column - OVERHANG, column + 1 + OVERHANG, view.west, view.east, east);
  const down = sweepShare(row - OVERHANG, row + 1 + OVERHANG, view.north, view.south, south);
  return Math.max(across[0], down[0]) <= Math.min(across[1], down[1]);
};

const tilesReaching = (view, sweep) => {
  const [east, south] = sweep;
  const found = [];
  for (
    let row = Math.floor(view.north - Math.max(0, south) - OVERHANG);
    row <= Math.floor(view.south - Math.min(0, south) + OVERHANG);
    row++
  )
    for (
      let column = Math.floor(view.west - Math.max(0, east) - OVERHANG);
      column <= Math.floor(view.east - Math.min(0, east) + OVERHANG);
      column++
    )
      if (shadowReaches({ column, row }, view, sweep)) found.push({ column, row });
  return found;
};

const keyOf = ({ column, row }) => `${column}/${row}`;

export const createTileStore = ({ onLoad, onDrop, onFail }) => {
  const tiles = new Map();
  let wanted = [];

  const load = async tile => {
    tile.request = new AbortController();
    try {
      const bytes = await readTile(SHADE_TILES, ZOOM, tile.column, tile.row, tile.request.signal);
      tile.request = null;
      tile.isReady = true;
      onLoad(tile, decodeEdges(bytes));
    } catch {
      tile.request = null;
      tile.failedAt = performance.now();
      if (tiles.get(keyOf(tile)) === tile) onFail();
    }
    loadNext();
  };

  const loadNext = () => {
    let loading = 0;
    for (const tile of tiles.values()) if (tile.request) loading++;
    for (const tile of wanted) {
      if (loading >= MOST_LOADING) return;
      if (tile.isReady || tile.request) continue;
      if (tile.failedAt && performance.now() - tile.failedAt < RETRY_AFTER) continue;
      loading++;
      load(tile);
    }
  };

  const forget = key => {
    const tile = tiles.get(key);
    tiles.delete(key);
    tile.request?.abort();
    if (tile.isReady) onDrop(tile);
  };

  return {
    want(view, sweep) {
      const x = (view.west + view.east) / 2 - 0.5;
      const y = (view.north + view.south) / 2 - 0.5;
      const distance = tile => Math.hypot(tile.column - x, tile.row - y);
      const keys = new Set();
      wanted = tilesReaching(view, sweep)
        .sort((a, b) => distance(a) - distance(b))
        .map(({ column, row }) => {
          const key = keyOf({ column, row });
          const tile = tiles.get(key) ?? { column, row };
          keys.add(key);
          tiles.delete(key);
          tiles.set(key, tile);
          return tile;
        });
      for (const [key, tile] of tiles)
        if (!keys.has(key) && (tiles.size > MOST_KEPT || !tile.isReady)) forget(key);
      loadNext();
    },
    ready: () => [...tiles.values()].filter(tile => tile.isReady),
    isWaiting: () => wanted.some(tile => !tile.isReady && !tile.failedAt),
    hasFailed: () => wanted.length > 0 && wanted.every(tile => tile.failedAt && !tile.isReady),
    retry() {
      for (const tile of wanted) tile.failedAt = 0;
      loadNext();
    },
    clear() {
      wanted = [];
      for (const key of [...tiles.keys()]) forget(key);
    },
  };
};
