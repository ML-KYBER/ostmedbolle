const CELL = 0.002;
const CELLS_PER_ROW = 100000;

export const cellOf = degrees => Math.floor(degrees / CELL);

export const cellKey = (row, column) => row * CELLS_PER_ROW + column;

const createReader = (bytes, start) => {
  let at = start;
  const unsigned = () => {
    let value = 0;
    let shift = 0;
    let byte;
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
  return { unsigned, signed };
};

const readNodes = (reader, scale, nodeCount) => {
  const nodeLat = new Float64Array(nodeCount);
  const nodeLon = new Float64Array(nodeCount);
  let lat = 0;
  let lon = 0;
  for (let node = 0; node < nodeCount; node++) {
    lat += reader.signed();
    lon += reader.signed();
    nodeLat[node] = lat / scale;
    nodeLon[node] = lon / scale;
  }
  return { nodeLat, nodeLon };
};

const readEdges = (reader, scale, edgeCount, { nodeLat, nodeLon }) => {
  const edgeFrom = new Int32Array(edgeCount);
  const edgeTo = new Int32Array(edgeCount);
  const edgeLength = new Float64Array(edgeCount);
  const shapeStart = new Int32Array(edgeCount + 1);
  const shapeLat = [];
  const shapeLon = [];
  let from = 0;
  for (let edge = 0; edge < edgeCount; edge++) {
    from += reader.unsigned();
    edgeFrom[edge] = from;
    edgeTo[edge] = from + reader.signed();
    edgeLength[edge] = reader.unsigned() / 10;
    const pointCount = reader.unsigned();
    shapeStart[edge] = shapeLat.length;
    let lat = Math.round(nodeLat[from] * scale);
    let lon = Math.round(nodeLon[from] * scale);
    for (let point = 0; point < pointCount; point++) {
      lat += reader.signed();
      lon += reader.signed();
      shapeLat.push(lat / scale);
      shapeLon.push(lon / scale);
    }
  }
  shapeStart[edgeCount] = shapeLat.length;
  return {
    edgeFrom,
    edgeTo,
    edgeLength,
    shapeStart,
    shapeLat: Float64Array.from(shapeLat),
    shapeLon: Float64Array.from(shapeLon),
  };
};

const buildAdjacency = (nodeCount, { edgeFrom, edgeTo }) => {
  const edgeCount = edgeFrom.length;
  const adjacencyStart = new Int32Array(nodeCount + 1);
  for (let edge = 0; edge < edgeCount; edge++) {
    adjacencyStart[edgeFrom[edge] + 1]++;
    adjacencyStart[edgeTo[edge] + 1]++;
  }
  for (let node = 0; node < nodeCount; node++) adjacencyStart[node + 1] += adjacencyStart[node];
  const adjacency = new Int32Array(edgeCount * 2);
  const next = adjacencyStart.slice(0, nodeCount);
  for (let edge = 0; edge < edgeCount; edge++) {
    adjacency[next[edgeFrom[edge]]++] = edge;
    adjacency[next[edgeTo[edge]]++] = edge;
  }
  return { adjacencyStart, adjacency };
};

const buildCells = ({ nodeLat, nodeLon }, { edgeFrom, edgeTo }) => {
  const cells = new Map();
  for (let edge = 0; edge < edgeFrom.length; edge++) {
    const a = edgeFrom[edge];
    const b = edgeTo[edge];
    const south = cellOf(Math.min(nodeLat[a], nodeLat[b]));
    const north = cellOf(Math.max(nodeLat[a], nodeLat[b]));
    const west = cellOf(Math.min(nodeLon[a], nodeLon[b]));
    const east = cellOf(Math.max(nodeLon[a], nodeLon[b]));
    for (let row = south; row <= north; row++)
      for (let column = west; column <= east; column++) {
        const key = cellKey(row, column);
        const list = cells.get(key);
        if (list) list.push(edge);
        else cells.set(key, [edge]);
      }
  }
  return cells;
};

export const readGraph = buffer => {
  const bytes = new Uint8Array(buffer);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'BMOG') throw new Error('gang.bin');
  const reader = createReader(bytes, 4);
  if (reader.unsigned() !== 1) throw new Error('gang.bin version');
  const scale = reader.unsigned();
  const nodeCount = reader.unsigned();
  const edgeCount = reader.unsigned();
  const nodes = readNodes(reader, scale, nodeCount);
  const edges = readEdges(reader, scale, edgeCount, nodes);
  return {
    nodeCount,
    ...nodes,
    ...edges,
    ...buildAdjacency(nodeCount, edges),
    cells: buildCells(nodes, edges),
  };
};
