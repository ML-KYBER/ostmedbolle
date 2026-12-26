export const VALUES_PER_EDGE = 6;

export const decodeEdges = bytes => {
  let position = 0;
  const readNumber = () => {
    let value = 0;
    let shift = 0;
    let byte;
    do {
      byte = bytes[position++];
      value |= (byte & 0x7f) << shift;
      shift += 7;
    } while (byte >= 0x80);
    return value;
  };
  const count = bytes.length ? readNumber() : 0;
  const edges = new Int16Array(count * VALUES_PER_EDGE);
  for (let column = 0; column < VALUES_PER_EDGE; column++)
    for (let i = column; i < edges.length; i += VALUES_PER_EDGE) {
      const value = readNumber();
      edges[i] = (value >>> 1) ^ -(value & 1);
    }
  for (let i = 0; i < edges.length; i++) if (i >= 3) edges[i] += edges[i - 3];
  return edges;
};
