const CURVES = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
};
const SETTINGS = ['offset', 'easing', 'composite'];
const JUMP = 1;

const curveOf = ease => CURVES[ease] ?? ease.match(/-?[\d.]+/g).map(Number);

const blossom = (a, b, r, s, t) =>
  a * (r * (1 - s) * (1 - t) + (1 - r) * s * (1 - t) + (1 - r) * (1 - s) * t) +
  b * (r * s * (1 - t) + r * (1 - s) * t + (1 - r) * s * t) +
  r * s * t;

const along = (a, b, s) => blossom(a, b, s, s, s);

const reach = ([, a, , b], level) => {
  if (level >= 1) return 1;
  let [low, high] = [0, 1];
  for (let i = 0; i < 32; i++) {
    const middle = (low + high) / 2;
    if (along(a, b, middle) < level) low = middle;
    else high = middle;
  }
  return high;
};

const piece = ([x1, y1, x2, y2], s, t) => {
  const part = (a, b) => {
    const [from, to] = [along(a, b, s), along(a, b, t)];
    return [blossom(a, b, s, s, t), blossom(a, b, s, t, t)].map(v => (v - from) / (to - from));
  };
  const [xs, ys] = [part(x1, x2), part(y1, y2)];
  const inside = value => Math.min(1, Math.max(0, value));
  const numbers = [inside(xs[0]), ys[0], inside(xs[1]), ys[1]];
  return `cubic-bezier(${numbers.map(value => +value.toFixed(4)).join(',')})`;
};

const spread = offsets => {
  const known = offsets.map(offset => offset ?? null);
  known[0] ??= 0;
  known[known.length - 1] ??= 1;
  return known.map((offset, i) => {
    if (offset !== null) return offset;
    let [from, to] = [i, i];
    while (known[from] === null) from--;
    while (known[to] === null) to++;
    return known[from] + ((known[to] - known[from]) * (i - from)) / (to - from);
  });
};

const stepsOf = ({ k, ease = 'linear', at, run }, name) => {
  const listed = Array.isArray(k)
    ? k
    : k[name].map((value, i) => ({ [name]: value, offset: k.offset?.[i] }));
  const offsets = spread(listed.map(frame => frame.offset));
  const steps = listed
    .map((frame, i) => ({ value: frame[name], share: offsets[i], ease: frame.easing ?? 'linear' }))
    .filter(step => step.value !== undefined);
  if (ease !== 'linear') {
    const curve = curveOf(ease);
    const marks = steps.map(({ share }) => (share <= 0 ? 0 : reach(curve, share)));
    steps.forEach((step, i) => {
      step.share = along(curve[0], curve[2], marks[i]);
      if (i < steps.length - 1)
        step.ease = steps.length > 2 ? piece(curve, marks[i], marks[i + 1]) : ease;
    });
  }
  return steps.map(step => ({ value: step.value, ease: step.ease, time: at + step.share * run }));
};

const join = (moves, name, before) => {
  const frames = before ? [before] : [];
  for (const one of moves) {
    const steps = stepsOf(one, name);
    const held = frames.at(-1);
    if (held) {
      if (held.time > steps[0].time + JUMP)
        throw new Error(`two motions of ${name} at ${Math.round(steps[0].time)}`);
      held.ease = 'linear';
      if (held.value !== steps[0].value) {
        const time = steps[0].time - JUMP;
        if (held.time >= time) held.time = time;
        else frames.push({ value: held.value, ease: 'linear', time });
      }
    }
    frames.push(...steps);
  }
  const [start, end] = [frames[0].time, frames.at(-1).time];
  return {
    k: frames.map(({ value, ease, time }, i) => ({
      [name]: value,
      offset: i < frames.length - 1 ? +((time - start) / (end - start)).toFixed(5) : 1,
      ...(ease !== 'linear' && { easing: ease }),
    })),
    at: +start.toFixed(1),
    run: +(end - start).toFixed(1),
  };
};

const propsOf = ({ k }) =>
  Object.keys(Array.isArray(k) ? Object.assign({}, ...k) : k).filter(
    name => !SETTINGS.includes(name),
  );

const tracksOf = (moves, open) => {
  const loops = moves.filter(one => one.loop);
  const once = moves.filter(one => !one.loop).sort((a, b) => a.at - b.at);
  const looped = new Set(loops.flatMap(propsOf));
  const tracks = [...new Set(once.flatMap(propsOf))].flatMap(name => {
    if (looped.has(name)) throw new Error(`${name} both loops and moves`);
    const mine = once.filter(one => propsOf(one).includes(name));
    const early = mine.filter(one => one.at < open);
    const late = mine.filter(one => one.at >= open);
    const made = early.length ? [join(early, name)] : [];
    if (!late.length) return made;
    const rest = made[0]?.k.at(-1)[name];
    if (made[0] && made[0].at + made[0].run > open + JUMP)
      throw new Error(`${name} runs past the opening and moves again`);
    const first = stepsOf(late[0], name)[0].value;
    const waits = rest !== undefined && rest !== first && late[0].at > open + JUMP;
    const before = waits && { value: rest, time: open };
    const { land, from, to } = late.find(one => one.land) ?? {};
    return [...made, { ...join(late, name, before), ...(land && { land, from, to }) }];
  });
  return [...tracks, ...loops];
};

export const layTracks = (things, open) =>
  things.map(thing => ({
    ...thing,
    ...(thing.moves && { moves: tracksOf(thing.moves, open) }),
    ...(thing.parts && { parts: layTracks(thing.parts, open) }),
  }));
