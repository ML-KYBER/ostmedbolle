import { DEPTHS } from '../../street/view.js';

const LAYERS = [
  ['.gade-skyline, .velk-fjern', DEPTHS.skyline],
  ['.gade-bagby, .gade-havn', DEPTHS.backRow],
  ['.gade-jord, .velk-maage', 0],
  ['.gade-strip, .velk-kaj, .velk-port, .velk-kant', 1],
  ['.gade-forgrund, .velk-naer', DEPTHS.front],
];

// Where on the way in the gate comes up under the crest, and where on the way on it has gone by.
const ASIDE = [
  { opacity: 1, offset: 0 },
  { opacity: 1, offset: 0.64 },
  { opacity: 0, offset: 0.76 },
  { opacity: 0, offset: 1 },
];
const BACK = [
  { opacity: 0, offset: 0 },
  { opacity: 0, offset: 0.7 },
  { opacity: 1, offset: 0.92 },
  { opacity: 1, offset: 1 },
];

export const hideCrest = hidden => document.documentElement.classList.toggle('velk-hoej', hidden);

const px = value => `${value.toFixed(2)}px`;

/** Moves the whole town at once, each layer as far as its depth says, and him in the middle of it. */
export const createCamera = (section, walker, crest) => {
  const layers = LAYERS.flatMap(([names, depth]) =>
    [...section.querySelectorAll(names)].map(node => ({ node, depth })),
  );
  const view = { home: 0, crowded: false };
  const parts = [
    ...layers.map(({ node, depth }) => [
      node,
      ({ gone, lift }) => `${px(gone * depth)} ${px(-lift)}`,
    ]),
    [walker, ({ spot, lift }) => `calc(-50% + ${px(spot - view.home)}) ${px(-lift)}`],
  ];

  const stand = frame => {
    for (const [node, at] of parts) node.style.translate = at(frame);
  };
  const release = () => {
    for (const [node] of parts) node.style.removeProperty('translate');
  };

  const film = ({ duration, frames }, crestFrames) => {
    const timing = { duration, fill: 'both' };
    const moves = parts.map(([node, at]) =>
      node.animate(
        frames.map(frame => ({ translate: at(frame) })),
        timing,
      ),
    );
    const [last] = moves.slice(-1);
    if (view.crowded) {
      moves.push(crest.animate(crestFrames, timing));
      hideCrest(crestFrames === ASIDE);
    }
    walker.classList.add('gaar');
    const arrived = last.finished.then(() => {
      stand(frames.at(-1));
      moves.forEach(move => move.cancel());
      walker.classList.remove('gaar');
    });
    return {
      arrived,
      hurry: rate => moves.forEach(move => move.updatePlaybackRate(rate)),
      finish: () => moves.forEach(move => move.finish()),
    };
  };

  return Object.assign(view, {
    stand,
    release,
    filmIn: way => film(way, ASIDE),
    filmOn: way => film(way, BACK),
  });
};
