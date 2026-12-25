import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit, firefox } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';

const port = 8000 + Math.floor(Math.random() * 900);
const fixtureFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'spil-')), 'fixtures.json');

(async () => {
  const made = spawnSync('node', [path.join(ROOT, 'tests/unit/games.mjs')], {
    env: { ...process.env, FIXTURES: fixtureFile, RUNS: '6' },
  });
  if (made.status) throw new Error(made.stdout.toString());
  const fixtures = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  const server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', path.join(ROOT, 'site')], {
    stdio: 'ignore',
  });
  await new Promise(resolve => setTimeout(resolve, 600));
  let failures = 0;
  try {
    for (const [name, engine] of [
      ['chromium', chromium],
      ['webkit', webkit],
      ['firefox', firefox],
    ]) {
      if (!fs.existsSync(engine.executablePath())) {
        console.log(`${name}: not installed, skipped`);
        continue;
      }
      const browser = await engine.launch();
      const page = await browser.newPage();
      await page.goto(`http://127.0.0.1:${port}/robots.txt`);
      const results = await page.evaluate(async list => {
        const core = await import('/assets/js/games/sim/core.js');
        const out = [];
        for (const fixture of list) {
          const sim = await import(`/assets/js/games/sim/${fixture.id}.js`);
          const result = core.replay(sim, fixture.head, fixture.chunks);
          out.push({
            score: result.score,
            print: JSON.stringify(result.game, (key, value) =>
              typeof value === 'function' ? undefined : value,
            ),
          });
        }
        return out;
      }, fixtures);
      fixtures.forEach((fixture, i) => {
        const same = results[i].score === fixture.score && results[i].print === fixture.print;
        if (!same) {
          failures++;
          console.log(`FAIL ${name} ${fixture.id} score ${results[i].score} vs ${fixture.score}`);
        }
      });
      console.log(`${name}: ${fixtures.length} replays checked`);
      await browser.close();
    }
  } finally {
    server.kill();
  }
  console.log(failures ? `${failures} failures` : 'every engine matches node exactly');
  process.exit(failures ? 1 : 0);
})();
