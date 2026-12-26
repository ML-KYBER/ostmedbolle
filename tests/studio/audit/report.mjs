import { createStudioSuite } from '../../support/studio/suite.mjs';
import { COLUMNS } from './screens-and-sizes.mjs';

const { check, finish } = createStudioSuite();

/** Gathers what was found per screen, engine and size. Each such row is one check. */
export const createReport = () => {
  const rows = new Map();
  const details = new Map();
  const describe = (id, entry) => {
    const list = details.get(id) ?? [];
    if (!list.includes(entry)) details.set(id, [...list, entry]);
  };

  const record = (where, key, value, texts = []) => {
    const id = `${where.screen}|${where.engine}|${where.size}`;
    const row = rows.get(id) ?? { screen: where.screen, engine: where.engine, size: where.size };
    row[key] = typeof value === 'number' ? (row[key] ?? 0) + value : value;
    rows.set(id, row);
    for (const text of texts) describe(id, `[${where.state} ${where.theme}] ${key}: ${text}`);
  };

  const recordPaint = (where, paint) => {
    const id = `${where.screen}|${where.engine}|${where.size}`;
    const row = rows.get(id);
    row.paint = Math.max(row.paint ?? 0, paint);
    if (paint >= 100)
      describe(id, `[${where.state} ${where.theme}] paint: ${paint} ms at 4x slowdown`);
  };

  const conclude = (screens, notes) => {
    const order = [...rows.values()].sort(
      (a, b) => screens.indexOf(a.screen) - screens.indexOf(b.screen),
    );
    for (const row of order) {
      const id = `${row.screen}|${row.engine}|${row.size}`;
      const cells = COLUMNS.map(key => `${key} ${row[key] ?? '-'}`);
      const paint = row.paint === undefined ? '' : ` paint ${row.paint}ms`;
      const bad = COLUMNS.some(key => row[key] > 0) || row.paint >= 100;
      const found = (details.get(id) ?? []).slice(0, 8).join('\n      ');
      check(`${row.screen} ${row.engine} ${row.size}`, !bad, `${cells.join(' ')}${paint} ${found}`);
    }
    for (const note of notes) console.log(`note: ${note}`);
  };

  return { record, recordPaint, conclude, finish };
};
