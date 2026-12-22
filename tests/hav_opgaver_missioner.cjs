const LINE = {
  hvede: words => words.GOALS.flour.short(6),
  sael: words => words.TASK.sael(0),
  vrag: words => words.TASK.vrag(0),
  storm: words => words.TASK.storm(0),
};
const NEAR = { sael: [2, -240, 0], vrag: [-138, -350, 0], storm: [190, -440, -0.8] };

const active = id => `v.missions.id === '${id}'`;
const REWARD = `!document.querySelector('#praemie').hidden`;

const giveBun = async ({ run, put, pick, offered }) => {
  if (await run(`Boolean(document.querySelector('#tilbud [data-valg="nej"]'))`))
    await pick('nej', 2);
  for (const turn of [0.7, 2.3, 3.9, 5.5]) {
    const head = await run('v.missions.live.spotNow()');
    await put(head.x + Math.cos(turn) * 12, head.z + Math.sin(turn) * 12, 0.88, 0);
    if (await offered('giv', 3)) break;
  }
  return pick('giv', 2);
};

const start = {
  async hvede({ dock, pick, sim }) {
    await dock('hvede');
    await pick('laeg');
    await pick('ja');
    await sim(6, active('hvede'));
    await sim(5);
  },
  async sael(tools) {
    await near(tools, 'sael');
  },
  async vrag(tools) {
    await near(tools, 'vrag');
  },
  async storm(tools) {
    await near(tools, 'storm');
  },
  async seks({ put, sim }) {
    await put(24, -442, 0, 4);
    await sim(8, active('seks'));
  },
};

const near = async ({ put, sim }, id) => {
  await put(...NEAR[id]);
  await sim(8, active(id));
  await sim(0.5);
};

const win = {
  async hvede({ dock, pick, sim }) {
    await dock('havn');
    await pick('laeg');
    await sim(12, REWARD);
  },
  async sael({ run, put, sim, page }) {
    for (let i = 0; i < 12 && (await run(`v.missions.id === 'sael'`)); i++) {
      const seal = await run(`(() => { const s = v.wildlife.seals.all.filter(s => s.under <= 0.2);
        return s[${i} % Math.max(1, s.length)] ? { x: s[0].x, z: s[0].z } : null; })()`);
      if (seal && !(await run('v.glasses.on'))) await put(seal.x, seal.z + 22, 0, 0);
      await sim(1);
      await page.evaluate(() => document.querySelector('#tilbud [data-valg="kig"]')?.click());
      await sim(5, `!v.glasses.on || ${REWARD}`);
      if (
        await page.evaluate(() =>
          document.querySelector('#maal-tekst').textContent.includes('3 af'),
        )
      )
        break;
    }
    await page.waitForFunction(() => !window.havet.voyage().missions.active);
  },
  async vrag({ run, put, sim }) {
    for (let i = 0; i < 24 && (await run(`v.missions.id === 'vrag'`)); i++) {
      const spot = await run('v.missions.live.spotNow()');
      if (spot) await put(spot.x + 4, spot.z + 3, 0.4, 0);
      await run(`v.act('horn', { down: true })`);
      await sim(1.3);
      await run(`v.act('horn-op')`);
      await sim(1);
    }
    await sim(6, REWARD);
  },
  async storm(tools) {
    const { run, sim } = tools;
    for (let i = 0; i < 8; i++) {
      const state = await run('v.missions.live?.spotNow() ?? null');
      if (!state || state.phase === 'graad') break;
      await sim(30, `v.missions.live?.spotNow().phase === 'aande'`);
      await sim(0.5);
      await run(`v.act('horn', { down: true })`);
      await sim(1.5);
    }
    await giveBun(tools);
    await sim(12, REWARD);
  },
  async seks({ run, put, sim, pick }) {
    const rock = await run(`({ x: v.places.get('seks').x, z: v.places.get('seks').z })`);
    for (let i = 0; i < 6; i++) {
      const goal = await run('v.missions.live?.spotNow() ?? null');
      if (!goal || (i > 0 && Math.hypot(goal.x - rock.x, goal.z - rock.z) < 3)) break;
      await run(`v.act('horn', { down: true })`);
      await sim(1.5);
      await put(goal.x + 6, goal.z + 6, 0.78, 3);
      await sim(4, 'at.speed < 0.2');
    }
    await put(rock.x + 16, rock.z + 18, 0.7, 2);
    await pick('tag', 14);
    await sim(20, REWARD);
  },
};

const failing = {
  async hvede(tools) {
    const { run, put, sim, offered } = tools;
    await run(`(() => { const real = o.update.bind(o);
      o.update = (...all) => { real(...all); if (window.tipping) at.roll = 0.95; }; return 1; })()`);
    for (let round = 1; round <= 3; round++) {
      if (round > 1) await start.hvede(tools);
      await put(170, -230, Math.PI / 2, 6);
      await run(
        `(window.tipping = true, v.helm = () => ({ throttle: 1, wheel: 0, aim: null }), 1)`,
      );
      await sim(40, `v.missions.live?.aboard <= 3`);
      await run('(window.tipping = false, v.helm = null, 1)');
      await run(`(v.drift.things.forEach(t => t.kind === 'saek' && (t.wet = 999)), 1)`);
      await sim(1);
      const waiting = await run('v.missions.active');
      if (round < 3) tools.check(`hvede: try ${round} is lost`, !waiting);
      else tools.check('hvede: the third loss waits for an answer', waiting);
      if (round === 1) {
        const thrown = await sim(20).then(
          () => '',
          error => error.message.split('\n')[0],
        );
        tools.check('hvede: a lost trip leaves no wave that throws', !thrown, thrown);
      }
      await run('(v.roller.send({ from: 0, away: 900 }), 1)');
      await sim(20);
    }
    return offered('ja', 12);
  },
  async sael({ run, put, sim, offered }) {
    for (let i = 0; i < 3; i++) {
      const seal = await run(`(() => { const s = v.wildlife.seals.all.find(s => s.under <= 0);
        return s && { x: s.x, z: s.z }; })()`);
      if (!seal) break;
      await put(seal.x, seal.z + 30, 0, 9);
      for (let step = 0; step < 8; step++) {
        await run('(at.speed = 9)');
        await sim(0.2);
      }
      await put(seal.x, seal.z + 40, 0, 0);
      await sim(10);
    }
    return offered('ja', 4);
  },
  async vrag({ run, put, sim, offered }) {
    for (let i = 0; i < 9 && (await run(`v.tries.count('vrag')`)) < 3; i++) {
      const spot = await run('v.missions.live.spotNow()');
      await put(spot.x + 3, spot.z + 2, 0.4, 0);
      await sim(0.5);
      await run(`v.act('horn', { down: true })`);
      await sim(2.4);
      await run(`v.act('horn-op')`);
      await sim(2);
    }
    return offered('ja', 4);
  },
  async storm({ run, sim }) {
    for (let i = 0; i < 40; i++) {
      await run('(at.x = 196, at.z = -446, at.speed = 0)');
      if (await sim(5, `Boolean(document.querySelector('#tilbud [data-valg="ja"]'))`)) return true;
    }
    return false;
  },
  async seks({ run, put, sim }) {
    const rock = await run(`({ x: v.places.get('seks').x, z: v.places.get('seks').z })`);
    for (let i = 0; i < 6; i++) {
      await put(rock.x, rock.z + 96, 0, 0);
      if (await sim(18, `Boolean(document.querySelector('#tilbud [data-valg="ja"]'))`)) return true;
    }
    return false;
  },
};

const after = async ({ run, sim, page, line, check }, name) => {
  await page.evaluate(() => document.querySelector('#praemie button')?.click());
  await sim(3);
  const [goal, shown] = [await run('v.goalNow()'), await line()];
  check(
    `${name}: goal line afterwards`,
    shown === goal.short && !goal.id.startsWith('opgave'),
    shown,
  );
  return goal.id;
};

const whole = id => async tools => {
  const { check, bank, saved, run, sim } = tools;
  await start[id](tools);
  if (!check(`${id}: starts`, await run(active(id)))) return;
  const before = await bank();
  await win[id](tools);
  const done = (await saved()).done[id];
  check(`${id}: is won`, Boolean(done), await run('v.missions.id'));
  const paid = (await bank()) - before;
  const reward = { hvede: 20, sael: 15, vrag: 30, storm: 30, seks: 66 }[id];
  check(`${id}: pays`, paid >= reward, `${paid}`);
  const next = await after(tools, id);
  if (id === 'hvede') check('hvede: then the fog', next === 'seks', next);
  if (id === 'seks')
    check('seks: then one of the rest', ['sael', 'vrag', 'storm'].includes(next), next);
  if (id === 'seks') return;
  const rich = await bank();
  await sim(2);
  await run(`v.missions.start('${id}')`);
  await sim(3);
  if (id === 'sael' || id === 'vrag' || id === 'storm') await near(tools, id);
  if (!check(`${id}: can be done again`, await run(active(id)))) return;
  await win[id](tools);
  const again = (await bank()) - rich;
  check(`${id}: again pays nothing`, !(await run('v.missions.active')) && again < 10, `${again}`);
};

const abandoned = id => async tools => {
  const { check, run, sim, put, line, saved, prompt, page } = tools;
  await start[id](tools);
  if (!check(`${id}: starts`, await run(active(id)))) return;
  check(
    `${id}: goal line shows the mission`,
    id === 'seks' || (await line()) === LINE[id](tools.words),
    await line(),
  );
  if (id === 'hvede') {
    await page.click('#knap-hjem');
    await page.waitForSelector('body[data-sted="kaj"]');
    await tools.cast();
    await sim(3);
    check('hvede: the back button ends the mission', await run('!v.missions.active'));
    const shown = await line();
    check(
      'hvede: the goal line is the story again',
      shown === (await run('v.goalNow().short')),
      shown,
    );
    check(
      'hvede: no floating sacks left',
      await run(`!v.drift.things.some(t => t.kind === 'saek')`),
    );
    await start.hvede(tools);
    check('hvede: can be started again', await run(active(id)));
    await win.hvede(tools);
    check('hvede: and won', Boolean((await saved()).done.hvede));
    return;
  }
  await put(0, -60, 0, 0);
  await sim(3);
  check(`${id}: sailing away ends it`, await run('!v.missions.active'));
  check(
    `${id}: goal line is the story again`,
    (await line()) === (await run('v.goalNow().short')) && !(await line()).startsWith('opgave'),
    await line(),
  );
  check(`${id}: nothing paid`, !(await saved()).done[id]);
  await put(0, -60, 0, 0);
  await sim(4);
  await start[id](tools);
  check(`${id}: can be started again`, await run(active(id)));
  await win[id](tools);
  check(`${id}: and won`, Boolean((await saved()).done[id]));
};

const threeTimes = id => async tools => {
  const { check, pick, sim, saved, bank, run } = tools;
  await start[id](tools);
  if (!check(`${id}: starts`, await run(active(id)))) return;
  const offered = await failing[id](tools);
  if (!check(`${id}: after three failed tries "Krumme klarer den" is offered`, offered)) return;
  const before = await bank();
  check(`${id}: the offer is taken`, await pick('ja'));
  if (id === 'storm')
    check('storm: the bun can be given after Krumme helped', await giveBun(tools));
  if (id === 'seks') await pick('tag', 20);
  await sim(20, REWARD);
  const done = (await saved()).done[id];
  if (!check(`${id}: the story goes on`, Boolean(done))) return;
  check(`${id}: pays when Krumme does it`, (await bank()) > before);
  check(`${id}: no "Flot klaret" when Krumme did it`, !done.perfect);
};

const ashore = id => async tools => {
  const { check, dock, pick, offered, page, sim, saved, bank, run, prompt, line } = tools;
  const poor = await bank();
  for (let i = 1; i <= 3; i++) {
    await dock(id);
    if (!check(`${id}: landing is offered (${i})`, await offered('land'))) return;
    if (i === 1)
      check(`${id}: no shortcut at once`, !(await prompt()).includes(tools.words.STUCK.skipYes));
    await pick('land');
    await sim(4, `document.body.dataset.sted === 'land'`);
    await page.waitForSelector('#land .fl-tilbage');
    await page.click('#land .fl-tilbage');
    await page.waitForSelector('body[data-sted="hav"]');
    await page.waitForSelector('#land', { state: 'hidden' });
    await sim(3);
    const far = await run(
      `Math.hypot(at.x - v.places.get('${id}').dock.x, at.z - v.places.get('${id}').dock.z)`,
    );
    check(`${id}: back at the boat (${i})`, far < 8, far);
    check(
      `${id}: the island's room is emptied (${i})`,
      (await page.locator('#land > *').count()) === 0,
    );
    check(
      `${id}: nothing paid for turning back`,
      !(await saved()).done[id] && (await bank()) - poor < 5,
    );
  }
  await dock(id);
  if (!check(`${id}: "Krumme klarer den" after three`, await offered('krumme'))) return;
  const before = await bank();
  await pick('krumme');
  await sim(1);
  check(
    `${id}: done and paid`,
    Boolean((await saved()).done[id]) && (await bank()) - before === (id === 'fyr' ? 15 : 20),
  );
  await after(tools, id);
  check(`${id}: goal has moved on`, (await line()) !== tools.words.GOALS[id].short);
  await dock(id);
  await offered('land');
  check(
    `${id}: no shortcut once done`,
    !(await prompt()).includes(tools.words.STUCK.skipYes),
    await prompt(),
  );
};

const three = ['fyr', 'ost', 'smoer'];
const sea = [
  ...['hvede', 'sael', 'vrag', 'storm', 'seks'].flatMap(id => {
    const done = id === 'seks' || id === 'hvede' ? three : ['fyr'];
    const sixes = id === 'seks' ? [...three, 'hvede'] : done;
    return [
      [`${id} whole`, sixes, whole(id)],
      [`${id} abandoned`, sixes, abandoned(id)],
      [`${id} three fails`, sixes, threeTimes(id)],
    ];
  }),
];
const land = [
  ['fyr ashore', [], ashore('fyr')],
  ['ost ashore', ['fyr'], ashore('ost')],
  ['smoer ashore', ['fyr', 'ost'], ashore('smoer')],
];

module.exports = { sea, land };
