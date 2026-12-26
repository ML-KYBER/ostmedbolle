import fs from 'node:fs';
import { createStudioClient } from '../../support/studio/client.mjs';
import { createStudioSite } from '../../support/studio/site.mjs';
import { check, greens, rowMap, startServer } from './common.mjs';

export async function runSmall(port) {
  const site = createStudioSite('studio-security-small');
  const api = createStudioClient(port);
  let stop = async () => {};
  try {
    stop = await startServer(port, site);
    const who = site.mint('Test A');
    const row = rowMap(await api.get('sikkerhed', who.cookie)).data;
    check(
      'small: every value is opened on a small database',
      row?.ok === true && /^Alle \d+ værdier åbnede/.test(row.stat),
      row?.stat,
    );
    site.php(
      'tx(fn () => db_run("UPDATE passkey SET enhed = ? WHERE id = ?", [random_bytes(80), $argv[1]])); echo 1;',
      [who.passkey],
    );
    const broken = await api.get('sikkerhed', who.cookie);
    check(
      'small: a changed sealed value turns data red',
      rowMap(broken).data?.ok === false && /kunne ikke åbnes/.test(rowMap(broken).data.stat),
      rowMap(broken).data?.stat,
    );
    check('small: the count follows', greens(broken) === 2, greens(broken));
  } finally {
    await stop();
    fs.rmSync(site.data, { recursive: true, force: true });
  }
}
