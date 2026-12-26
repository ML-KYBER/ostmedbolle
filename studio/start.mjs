import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../tests/support/paths.mjs';
import { importPlaces, startStudio, studioAdmin } from '../tests/support/studio/server.mjs';

/** Studio on this computer, with the site's places in it and an invitation for whoever starts it. */
const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '8001' },
    data: { type: 'string', default: path.join(ROOT, 'data/studio') },
  },
});
const isNew = !existsSync(values.data);

mkdirSync(values.data, { recursive: true, mode: 0o700 });
const { base, env } = await startStudio({ data: values.data, port: Number(values.port) });
if (isNew) importPlaces(env);

console.log(`BMO Studio: ${base}`);
const [code] = studioAdmin(env, ['inviter', 'Gæst']).stdout.match(/#invit=\S+/) ?? [];
if (code) console.log(`Join with a passkey, the link works once: ${base}/${code}`);
