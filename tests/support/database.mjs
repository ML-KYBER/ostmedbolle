import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Reads or prepares what the server keeps in one of its databases. */
export const inDatabase = (data, name, run) => {
  const database = new DatabaseSync(path.join(data, `${name}.sqlite`), { timeout: 5000 });
  const close = () => database.close();
  let result;
  try {
    result = run(database);
  } catch (error) {
    close();
    throw error;
  }
  if (result instanceof Promise) return result.finally(close);
  close();
  return result;
};

export const rowsOf = (data, name, sql, ...values) =>
  inDatabase(data, name, database => database.prepare(sql).all(...values));
