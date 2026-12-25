import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit, firefox } from '../../support/browsers.mjs';
import { ROOT } from '../../support/paths.mjs';
import { emptyFolder, siteAddress } from '../../support/server.mjs';
import { createSuite } from '../../support/suite.mjs';

const { check, finish } = createSuite();
const BASE = await siteAddress();

// The same games are played in Node first: every browser has to end on the same score and state.
const recorded = path.join(emptyFolder('games'), 'recorded.json');
execFileSync('node', [path.join(ROOT, 'tests/unit/games.test.mjs')], {
  env: { ...process.env, FIXTURES: recorded, RUNS: '6' },
});
const fixtures = JSON.parse(fs.readFileSync(recorded, 'utf8'));

for (const engine of [chromium, webkit, firefox]) {
  const browser = await engine.launch();
  const page = await browser.newPage();
  await page.goto(`${BASE}/robots.txt`);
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
  for (const [i, { id, score, print }] of fixtures.entries())
    check(
      `${engine.name()} replays ${id}`,
      results[i].score === score && results[i].print === print,
      `score ${results[i].score}, in Node ${score}`,
    );
  await browser.close();
}
finish();
