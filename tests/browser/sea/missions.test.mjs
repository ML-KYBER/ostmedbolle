import { wanted } from '../../support/suite.mjs';
import { check, finish, launch, open, clean, seaTools, lines } from './common.mjs';
import { sea, land } from './missions-parts.mjs';

const store = (done, extra = {}) => ({
  'bmo-hav': {
    trips: 1,
    met: true,
    found: ['havn', 'fyr', 'ost', 'smoer', 'sael', 'hvede', 'vrag', 'storm', 'seks', 'ukendt'],
    done: Object.fromEntries(done.map(id => [id, {}])),
    ...extra,
  },
});

const session = async (browser, name, done, plan) => {
  if (!wanted(name)) return;
  const visit = await open(browser, { size: [1024, 700], store: store(done) });
  const tools = { ...seaTools(visit.page), page: visit.page, check, name, words: lines };
  try {
    await tools.cast();
    await plan(tools);
    await clean(name, visit);
  } catch (error) {
    check(`${name}: ran to the end`, false, error.message.split('\n')[0]);
  }
  await visit.context.close();
};

const browser = await launch();
const queue = [...sea, ...land];

const lane = async () => {
  while (queue.length) await session(browser, ...queue.shift());
};

await Promise.all([lane(), lane(), lane(), lane()]);
await browser.close();
finish();
