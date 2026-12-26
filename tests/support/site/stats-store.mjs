import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { inDatabase, rowsOf } from '../database.mjs';
import { ROOT } from '../paths.mjs';
import { emptyFolder, serve } from '../server.mjs';

const TEAM_KEY = [
  'require "studio/app/config.php"; require "studio/app/stats.php";',
  '$db = stats_db(true); $s = $db->prepare("INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?)");',
  '$s->bindValue(1, sodium_crypto_scalarmult_base(random_bytes(32)), PDO::PARAM_LOB);',
  '$s->bindValue(2, time()); $s->execute();',
].join(' ');

/** A site that counts visitors into a data folder of its own, and what has been written there. */
export const serveCounting = async () => {
  const data = emptyFolder('stats');
  const env = { BMO_DATA: data };
  // Nothing is counted before the team has a key to seal the numbers with.
  execFileSync('php', ['-r', TEAM_KEY], { cwd: ROOT, env: { ...process.env, ...env } });
  const { address } = await serve({ env });

  const has = name => existsSync(path.join(data, `${name}.sqlite`));
  const rows = (name, sql) => (has(name) ? rowsOf(data, name, sql) : []);
  const empty = (name, ...tables) => {
    if (!has(name)) return;
    inDatabase(data, name, database => {
      for (const table of tables) database.exec(`DELETE FROM ${table}`);
    });
  };

  return {
    address,
    counts: () =>
      Object.fromEntries(
        rows(
          'stat',
          "SELECT felt || ':' || vaerdi AS what, SUM(n) AS n FROM taeller GROUP BY felt, vaerdi",
        ).map(({ what, n }) => [what, n]),
      ),
    records: () =>
      rows('samtykke', 'SELECT valg, version FROM samtykke ORDER BY rowid').map(
        ({ valg, version }) => `${valg}|${version}`,
      ),
    reset: () => {
      empty('stat', 'taeller', 'minut');
      empty('samtykke', 'samtykke');
    },
  };
};
