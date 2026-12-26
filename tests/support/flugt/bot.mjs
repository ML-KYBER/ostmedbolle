const MID = 0.41;

function nextLane(game, ahead) {
  let best = null;
  for (const item of game.items) {
    if (item.k !== 'gap' || item.x + item.w < game.x - 0.3 || item.x - game.x > ahead) continue;
    if (!best || item.x < best.x) best = item;
  }
  return best ? (best.lo + best.hi) / 2 : 4.5;
}

function steer(game, offset) {
  const centre = game.y + MID;
  const target = nextLane(game, 30) + offset;
  return centre < target - 0.15 && game.vy < 1.5 ? ['d', 'e'] : [];
}

function slicesAhead(game, reach) {
  for (const item of game.items)
    if (
      item.k === 'slice' &&
      !item.taken &&
      !item.missed &&
      item.x > game.x - 0.5 &&
      item.x - game.x < reach
    )
      return true;
  return false;
}

export function createBot(sim, options = {}) {
  const horizon = options.horizon ?? 288;
  const every = options.every ?? 4;
  const holds = options.holds ?? [14, 29, 120];
  const offsets = options.offsets ?? [0, 0.8, -0.8];
  let last = -Infinity;

  const rollout = (game, first, script, offset) => {
    let shaves = 0;
    const f = sim.fork(game, name => {
      if (name === 'near') shaves++;
    });
    for (const code of first) f.input(code);
    let s = 0;
    for (let i = 0; i < horizon; i++) {
      if (i > 0) {
        while (s < script.length && script[s][0] === i) f.input(script[s++][1]);
        if (i % every === 0 && f.mode === 'fly' && !f.shore)
          for (const code of steer(f, offset)) f.input(code);
      }
      f.step();
      if (f.over) return [i, 0, shaves];
    }
    return [horizon, (f.slices - game.slices - shaves) * 4 - shaves, shaves];
  };

  const plans = game => {
    const reset = [];
    if (game.dive) reset.push('t');
    if (game.mode === 'fly' && !game.shore) {
      const list = [];
      for (const offset of offsets) {
        list.push({ first: reset, script: [], offset });
        list.push({ first: [...reset, 'd', 'e'], script: [], offset });
      }
      return list;
    }
    const release = game.held ? [...reset, 'e'] : reset;
    const list = [{ first: release, script: [], offset: 0 }];
    if (game.held && !game.grounded) list.push({ first: reset, script: [], offset: 0 });
    for (const hold of holds)
      list.push({ first: [...release, 'd'], script: [[hold, 'e']], offset: 0 });
    if (!game.grounded) list.push({ first: [...release, 's'], script: [[24, 't']], offset: 0 });
    return list;
  };

  const delays = [8, 16, 24, 36, 52, 72, 100, 140];

  const best = (game, list) => {
    let pick = null;
    let score = -Infinity;
    let life = 0;
    let close = 0;
    for (const plan of list) {
      const [alive, got, shaves] = rollout(game, plan.first, plan.script, plan.offset);
      const value = alive * 1000 + got;
      if (value > score) {
        score = value;
        pick = plan;
        life = alive;
        close = shaves;
      }
      if (plan.stop && alive === horizon && shaves === 0) break;
    }
    return { pick, score, life, close };
  };

  const choose = game => {
    const list = plans(game);
    if (game.mode === 'run' && !slicesAhead(game, game.speed * (horizon / 240) + 1)) {
      const [alive, , shaves] = rollout(game, list[0].first, list[0].script, 0);
      if (alive === horizon && shaves === 0) return list[0].first;
    }
    const now = best(game, list);
    if ((now.life === horizon && now.close === 0) || (game.mode === 'fly' && !game.shore))
      return now.pick.first;
    const wait = list[0].first;
    const later = [];
    for (const delay of delays)
      for (const hold of holds)
        later.push({
          first: wait,
          script: [
            [delay, 'd'],
            [delay + hold, 'e'],
          ],
          offset: 0,
          stop: true,
        });
    const then = best(game, later);
    return then.score > now.score ? then.pick.first : now.pick.first;
  };

  return {
    decide(game) {
      if (game.over || game.tick - last < every) return [];
      last = game.tick;
      return choose(game);
    },
  };
}

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How long a press is held, in seconds: a big thing needs the most.
function holdFor(game, item, width, random) {
  const big =
    (item.k === 'rock' && (item.h > 1 || width > 1.6)) ||
    (item.k === 'pit' && item.w > game.speed * 0.38);
  if (big) return 0.34 + 0.06 * random();
  if (item.k === 'pit' || width > 1) return 0.22 + 0.08 * random();
  return 0.16 + 0.1 * random();
}

/** A rock that stands against one already planned for is the same obstacle. */
function partOfARock(game, item, seen) {
  let joined = false;
  for (const other of game.items)
    if (
      other !== item &&
      seen.has(other.id) &&
      other.k === 'rock' &&
      item.k === 'rock' &&
      Math.abs(other.x + other.w - item.x) < 0.05
    )
      joined = true;
  return joined;
}

export function createCasualBot(sim, seed, options = {}) {
  const random = seededRandom(seed);
  const scatter = options.scatter ?? 0.09;
  const slip = options.slip ?? 0.04;
  const reaction = options.reaction ?? 0.22;
  const sight = sim.REACH.ahead;
  const seen = new Set();
  const presses = [];
  let lastPuff = -Infinity;
  let holding = 0;
  const gauss = () => (random() + random() + random() + random() - 2) * 1.7320508075688772;

  const plan = (game, item) => {
    if (item.k === 'bat' && item.y > 1.2) return;
    let width = item.k === 'bat' ? sim.SIZES.bat[0] : item.w;
    if (item.k === 'rock')
      for (const other of game.items)
        if (other.k === 'rock' && Math.abs(other.x - (item.x + width)) < 0.05) width += other.w;
    const hold = holdFor(game, item, width, random);
    const lead = Math.min(hold + 0.11, 0.34);
    const closing = game.speed + (item.k === 'bat' ? item.vx : 0);
    const at =
      (item.x - game.x + width / 2) / closing -
      lead +
      scatter * gauss() +
      (random() < slip ? 0.15 : 0);
    const when = Math.max(reaction + 0.05 * random(), at);
    const wrong = random() < slip;
    presses.push({
      tick: game.tick + Math.round(when * 240),
      hold: Math.round((wrong ? 0.06 : hold) * 240),
    });
    presses.sort((a, b) => a.tick - b.tick);
  };

  const puff = (game, codes) => {
    const target = nextLane(game, sight) - 0.5 + 0.25 * gauss();
    const gap = 0.14 + random() * 0.08;
    if (
      game.y + MID < target &&
      game.vy < 0.5 &&
      (game.tick - lastPuff) / 240 > gap &&
      random() > slip
    ) {
      lastPuff = game.tick;
      codes.push('d', 'e');
    }
  };

  return {
    decide(game) {
      if (game.over) return [];
      for (const item of game.items) {
        if (seen.has(item.id) || item.x - game.x > sight) continue;
        seen.add(item.id);
        if (item.k === 'slice' || item.k === 'gap' || item.k === 'lantern') continue;
        if (game.mode === 'fly' && !game.shore) continue;
        if (!partOfARock(game, item, seen)) plan(game, item);
      }
      const codes = [];
      if (holding && game.tick >= holding) {
        codes.push('e');
        holding = 0;
      }
      if (game.mode === 'fly' && !game.shore) {
        presses.length = 0;
        puff(game, codes);
        return codes;
      }
      if (presses.length && game.tick >= presses[0].tick) {
        const press = presses.shift();
        codes.push('d');
        holding = game.tick + Math.max(1, press.hold);
      }
      return codes;
    },
  };
}
