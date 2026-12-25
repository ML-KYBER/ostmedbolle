import { BASE, HOUSES, check, clean, open, run } from './house-films-lib.mjs';

const SIZES = {
  'lille telefon': [320, 568],
  telefon: [390, 844],
  'telefon på tværs': [844, 390],
  tablet: [820, 1180],
  'tablet på tværs': [1180, 820],
  computer: [1440, 900],
  'stor skærm': [2560, 1300],
};

const build = async houses => {
  const { loadScene } = await import('/assets/js/doors/scenes/index.js');
  const { createSet, pace } = await import('/assets/js/doors/scenes/kit.js');
  const { makeCamera, pointOn } = await import('/assets/js/doors/town.js');
  const { compactLayout } = await import('/assets/js/core/config.js');
  const { walkTo } = await import('/assets/js/street/street.js');
  const settings = ['offset', 'easing', 'composite'];
  const links = [...document.querySelectorAll('.univers-kort .uk')];
  const trouble = [];
  const inspect = (thing, plan, tell) => {
    const taken = new Set();
    for (const { k, at, run, loop } of thing.moves ?? []) {
      const phase = loop ? 'loop' : at < plan.open ? 'before' : 'after';
      const frames = Array.isArray(k) ? k : [k];
      for (const name of new Set(frames.flatMap(Object.keys))) {
        if (settings.includes(name)) continue;
        const spots = loop ? ['before', 'after'] : [phase];
        for (const spot of spots) {
          if (taken.has(name + spot)) tell(`two motions of ${name} ${spot} the opening`);
          taken.add(name + spot);
        }
      }
      if (/NaN|undefined|null/.test(JSON.stringify(k))) tell('a number is missing');
      if (loop) continue;
      if (at + run > plan.end + 2) tell(`runs ${Math.round(at + run - plan.end)} ms too long`);
      const steps = frames.map(frame => frame.offset);
      if (steps.some((step, i) => i && step < steps[i - 1])) tell('steps go backwards');
    }
    for (const part of thing.parts ?? []) inspect(part, plan, tell);
  };
  for (const id of houses) {
    const i = links.findIndex(link => link.matches(`.h-${id}`));
    walkTo(i, true);
    await new Promise(resolve => setTimeout(resolve, 300));
    const item = links[i].closest('li');
    for (const night of [false, true]) {
      const tell = text => trouble.push(`${id}${night ? ' at night' : ''}: ${text}`);
      try {
        const { scene, art } = await loadScene(id);
        const compact = compactLayout.matches;
        const view = {
          width: innerWidth,
          height: innerHeight,
          compact,
          upright: innerHeight > innerWidth,
          night,
          at: pace(compact),
          on: point => pointOn(item, point),
        };
        const camera = makeCamera(scene.camera(view));
        const hat = 'krone';
        const set = createSet({ ...view, art, camera, item, hat, seed: scene.seed });
        const plan = scene.stage(set, view);
        const { things } = set.result(plan.open);
        for (const thing of things) inspect(thing, plan, tell);
        if (plan.cut > plan.open || plan.open >= plan.end) tell('the times are out of order');
        if (plan.end > (compact ? 3400 : 3900)) tell(`${plan.end} ms is too long`);
        const size = Math.round(JSON.stringify({ things, art }).length / 1024);
        if (size > 260) tell(`${size} KB to carry to the next page`);
      } catch (error) {
        tell(error.message);
      }
    }
  }
  return [...new Set(trouble)];
};

run(
  'husintro_scener',
  Object.entries(SIZES).map(([name, [width, height]]) => [
    name,
    async label => {
      const touch = width < 1200;
      const options = { viewport: { width, height }, hasTouch: touch, isMobile: touch };
      const visit = await open('chromium computer', options);
      await visit.page.goto(`${BASE}/`);
      await visit.page.waitForSelector('.gade.spil .by-chip', { timeout: 20000 });
      const trouble = await visit.page.evaluate(build, HOUSES);
      for (const house of HOUSES) {
        const mine = trouble.filter(line => line.startsWith(house));
        check(`${label}, ${house}: scenen kan bygges`, mine.length === 0, mine.slice(0, 4));
      }
      await clean(label, visit);
      await visit.context.close();
    },
  ]),
);
