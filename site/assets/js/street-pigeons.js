const NEAR = 0.95;
const FAR = 2.4;
const AWAY_MS = 9000;
const GAP_MS = 130;

export function setupPigeons(world) {
  const flocks = new Map();
  for (const bird of world.strip.querySelectorAll('.liv.fugl')) {
    const gap = [...bird.classList].find(name => /^n\d+$/.test(name)) || 'n';
    if (!flocks.has(gap)) flocks.set(gap, { birds: [], x: null, state: 'sit', since: 0, runs: [] });
    flocks.get(gap).birds.push(bird);
  }

  const settle = (flock, state) => {
    for (const run of flock.runs) run.cancel();
    flock.runs = [];
    flock.state = state;
    flock.since = performance.now();
    for (const bird of flock.birds) {
      bird.classList.remove('letter');
      bird.classList.toggle('vaek', state === 'away');
    }
  };
  const fly = (flock, frames, easing, state) => {
    flock.state = 'flying';
    flock.runs = flock.birds.map((bird, i) => {
      bird.classList.remove('vaek');
      bird.classList.add('letter');
      return bird.animate(frames, {
        duration: 1500,
        delay: i * GAP_MS,
        easing,
        fill: state === 'away' ? 'both' : 'backwards',
      });
    });
    flock.runs[flock.runs.length - 1].finished.then(
      () => flock.state === 'flying' && settle(flock, state),
      () => flock.state === 'flying' && settle(flock, 'sit'),
    );
  };
  const lift = (flock, east) => {
    const u = world.unit();
    for (const bird of flock.birds) bird.classList.toggle('mod-oest', east);
    fly(
      flock,
      [
        { transform: 'translate3d(0,0,0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate3d(${-u * 0.07}px,${-u * 0.55}px,0) rotate(34deg)`,
          opacity: 1,
          offset: 0.42,
        },
        { transform: `translate3d(${-u * 0.2}px,${-u * 1.7}px,0) rotate(26deg)`, opacity: 0 },
      ],
      'cubic-bezier(0.35, 0, 0.7, 1)',
      'away',
    );
  };
  const land = flock => {
    const u = world.unit();
    fly(
      flock,
      [
        { transform: `translate3d(${u * 0.22}px,${-u * 1.6}px,0) rotate(-30deg)`, opacity: 0 },
        {
          transform: `translate3d(${u * 0.08}px,${-u * 0.5}px,0) rotate(-24deg)`,
          opacity: 1,
          offset: 0.6,
        },
        { transform: 'translate3d(0,0,0) rotate(0deg)', opacity: 1 },
      ],
      'cubic-bezier(0.2, 0.6, 0.4, 1)',
      'sit',
    );
  };

  const look = () => {
    for (const flock of flocks.values()) {
      const hidden = flock.birds[0].classList.contains('ude');
      if (hidden) {
        if (flock.state !== 'sit') settle(flock, 'sit');
        continue;
      }
      if (flock.state === 'flying' || !world.live()) continue;
      flock.x ??= world.spot(flock.birds[0]);
      const apart = world.walkerAt() - flock.x;
      const reach = Math.abs(apart) / world.unit();
      if (flock.state === 'sit' && reach < NEAR) lift(flock, apart < 0);
      else if (flock.state === 'away' && reach > FAR && performance.now() - flock.since > AWAY_MS)
        land(flock);
    }
  };
  world.onStep(look);
  world.onRest(look);
  world.onResize(() => flocks.forEach(flock => (flock.x = null)));
  world.onLive(on => !on && flocks.forEach(flock => flock.state !== 'sit' && settle(flock, 'sit')));

  return {
    duer: {
      show() {
        for (const flock of flocks.values())
          if (flock.birds[0].classList.contains('ude')) continue;
          else if (flock.state === 'sit') lift(flock, world.walkerAt() < (flock.x ?? 0));
          else if (flock.state === 'away') land(flock);
      },
      dispose() {
        flocks.forEach(flock => settle(flock, 'sit'));
      },
    },
  };
}
