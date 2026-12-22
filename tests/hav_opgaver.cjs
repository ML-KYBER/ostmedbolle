const { check, finish, launch, open, clean, seaTools, words } = require('./hav_lib.cjs');
const { sea, land } = require('./hav_opgaver_missioner.cjs');

const ONLY = process.argv.slice(2).find(value => !value.startsWith('http'));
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
  if (ONLY && !name.startsWith(ONLY)) return;
  const started = Date.now(),
    visit = await open(browser, { size: [1024, 700], store: store(done) }),
    tools = { ...seaTools(visit.page), page: visit.page, check, name, words: await words() };
  try {
    await tools.cast();
    await plan(tools);
    await clean(name, visit);
  } catch (error) {
    check(
      `${name}: ran to the end`,
      false,
      error.message
        .split('\n')
        .slice(0, process.env.TIDER ? 30 : 1)
        .join(' / '),
    );
  }
  await visit.context.close();
  if (process.env.TIDER) console.log(name, (Date.now() - started) / 1000, 's');
};

(async () => {
  const browser = await launch();
  const queue = [...sea, ...land],
    lane = async () => {
      while (queue.length) await session(browser, ...queue.shift());
    };
  await Promise.all([lane(), lane(), lane(), lane()]);
  await browser.close();
  finish();
})();
