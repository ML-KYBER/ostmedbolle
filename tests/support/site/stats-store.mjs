import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../paths.mjs';
import { emptyFolder, serve } from '../server.mjs';

/** A site that counts visitors into a data folder of its own, and what has been written there. */

const TEAM_KEY = [
  'require "studio/app/config.php"; require "studio/app/stats.php";',
  '$db = stats_db(true); $s = $db->prepare("INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)");',
  '$s->bindValue(1, sodium_crypto_scalarmult_base(random_bytes(32)), PDO::PARAM_LOB);',
  '$s->bindValue(2, time()); $s->execute();',
].join(' ');

export const serveCounting = async () => {
  const data = emptyFolder('stats');
  const env = { BMO_DATA: data };
  // Nothing is counted before the team has a key to seal the numbers with.
  execFileSync('php', ['-r', TEAM_KEY], { cwd: ROOT, env: { ...process.env, ...env } });
  const { address } = await serve({ env });

  const has = file => existsSync(path.join(data, file));
  const sql = (file, query) =>
    execFileSync('sqlite3', [path.join(data, file), query], { encoding: 'utf8' }).trim();
  const rows = (file, query) => (has(file) ? sql(file, query).split('\n').filter(Boolean) : []);

  return {
    address,
    counts: () =>
      Object.fromEntries(
        rows(
          'stat.sqlite',
          "SELECT felt || ':' || vaerdi, SUM(n) FROM taeller GROUP BY felt, vaerdi",
        ).map(line => {
          const [key, n] = line.split('|');
          return [key, Number(n)];
        }),
      ),
    records: () => rows('samtykke.sqlite', 'SELECT valg, version FROM samtykke ORDER BY rowid'),
    reset: () => {
      if (has('stat.sqlite')) sql('stat.sqlite', 'DELETE FROM taeller; DELETE FROM minut;');
      if (has('samtykke.sqlite')) sql('samtykke.sqlite', 'DELETE FROM samtykke;');
    },
  };
};
