export const HILLS = [
  [-900, -60],
  [120, 0],
  [1000, 300],
  [1540, 140],
  [2380, 520],
  [2960, 290],
  [3820, 800],
  [4440, 470],
  [5120, 900],
  [5560, 690],
  [6020, 1010],
  [6500, 740],
  [7420, 1390],
  [8080, 960],
  [8740, 1420],
  [9280, 1150],
  [10180, 1150],
  [11560, 2080],
  [12360, 1560],
  [13180, 2130],
  [13780, 1790],
  [14360, 2160],
  [14840, 1900],
  [15360, 2290],
  [15920, 1980],
  [17120, 2860],
  [17900, 2420],
];

export const BRIDGE = [9280, 10180];
export const LIP = 17900;
export const SEA = 3040;
export const BOAT = 19150;
export const SLICES = [
  [3240, 165],
  [4700, 180],
  [5760, 220],
  [8300, 185],
  [9720, 180],
  [12570, 124],
  [14020, 240],
  [16120, 132],
];
export const TOASTER = 13780;

const CREST = 0.42;

export const heightAt = x => {
  let index = 1;
  while (index < HILLS.length - 1 && HILLS[index][0] < x) index++;
  const [x0, y0] = HILLS[index - 1];
  const [x1, y1] = HILLS[index];
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  const skew = t + (y1 > y0 ? CREST : -CREST) * t * (1 - t);
  return y0 + ((y1 - y0) * (1 - Math.cos(Math.PI * skew))) / 2;
};

export const slopeAt = x => (heightAt(x + 3) - heightAt(x - 3)) / 6;
