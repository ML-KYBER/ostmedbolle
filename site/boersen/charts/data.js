export const niceTicks = (low, high, wanted = 5) => {
  const rough = (high - low) / wanted || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(factor => factor * power).find(size => size >= rough);
  const ticks = [];
  for (let tick = Math.floor(low / step) * step; tick < high + step; tick += step) {
    ticks.push(Math.round(tick * 1000) / 1000);
    if (tick >= high) break;
  }
  return ticks;
};

const halfYearAverages = series => {
  const buckets = new Map();
  for (const [month, value] of series) {
    const period = `${month.slice(0, 4)} H${Number(month.slice(5)) <= 6 ? 1 : 2}`;
    if (!buckets.has(period)) buckets.set(period, []);
    buckets.get(period).push(value);
  }
  return new Map(
    [...buckets].map(([period, values]) => [
      period,
      values.reduce((sum, value) => sum + value, 0) / values.length,
    ]),
  );
};

// The bun and Danish bread, both set to 100 in the first half year with a price.
export const inflationRows = (market, cpi) => {
  const periods = market.index.filter(row => row.medianPris != null);
  const base = periods[0]?.medianPris;
  const bread = cpi?.hentet && cpi.serier?.broed ? halfYearAverages(cpi.serier.broed) : null;
  const breadBase = bread?.get(periods[0]?.period);
  return periods.map(row => ({
    period: row.period,
    bolle: (row.medianPris / base) * 100,
    brod: breadBase && bread.has(row.period) ? (bread.get(row.period) / breadBase) * 100 : null,
  }));
};
