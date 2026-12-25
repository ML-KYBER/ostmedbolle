import { STEP, createRandom } from './core.js';

export const ROUNDS = [
  [6, 50],
  [8, 70],
  [10, 90],
];

const MOTIF_COUNT = 10;

export const INPUTS = { f: 1 };

export function create({ seed }, emit = () => {}) {
  const random = createRandom(seed);
  const game = {
    round: 0,
    score: 0,
    cards: [],
    open: [],
    bad: null,
    badT: 0,
    left: 0,
    time: 0,
    streak: 0,
    wait: false,
    done: false,
    over: false,
    deal: 0,
    timers: [],
  };

  const shuffle = items => {
    for (let i = items.length - 1; i > 0; i--) {
      const j = (random() * (i + 1)) | 0;
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  };

  const later = (seconds, action) => game.timers.push({ left: seconds, action });

  const hideMismatch = () => {
    if (!game.bad) return;
    for (const i of game.bad) game.cards[i].up = false;
    game.bad = null;
    game.badT = 0;
  };

  const dealRound = () => {
    const [pairs, seconds] = ROUNDS[game.round];
    const motifs = shuffle([...Array(MOTIF_COUNT).keys()]).slice(0, pairs);
    game.cards = shuffle([...motifs, ...motifs]).map(motif => ({ m: motif, up: false, ok: false }));
    game.left = pairs;
    game.time = seconds;
    game.open = [];
    game.bad = null;
    game.badT = 0;
    game.streak = 0;
    game.wait = false;
    game.deal++;
    emit('deal', game.round);
  };

  const finish = () => {
    game.over = true;
    emit('end');
  };

  const clearRound = () => {
    game.wait = true;
    const bonus = Math.ceil(game.time) * 2;
    game.score += bonus;
    emit('clear', bonus);
    later(0.45, () => {
      if (game.round < ROUNDS.length - 1) {
        emit('cleared', bonus);
        later(1.3, () => {
          game.round++;
          dealRound();
        });
      } else {
        game.done = true;
        emit('allDone');
        later(1.7, finish);
      }
    });
  };

  const flipCard = index => {
    const card = game.cards[index];
    if (!card || game.wait || game.done || card.ok) return;
    if (game.bad) {
      const wasMismatch = game.bad.includes(index);
      hideMismatch();
      if (wasMismatch) return;
    }
    if (card.up) return;
    card.up = true;
    emit('flip', index);
    game.open.push(index);
    if (game.open.length < 2) return;
    const [first, second] = game.open;
    game.open = [];
    if (game.cards[first].m === game.cards[second].m) {
      game.streak++;
      const points = 10 + 5 * (game.streak - 1);
      game.score += points;
      game.cards[first].ok = game.cards[second].ok = true;
      emit('match', second, points);
      if (--game.left === 0) clearRound();
    } else {
      game.streak = 0;
      game.bad = [first, second];
      game.badT = 1.1;
      emit('mismatch');
    }
  };

  const timeUp = () => {
    game.done = true;
    hideMismatch();
    emit('timeUp');
    later(1.7, finish);
  };

  game.input = (code, [index]) => flipCard(index);

  game.step = () => {
    const dt = STEP;
    if (game.badT > 0) {
      game.badT -= dt;
      if (game.badT <= 0) hideMismatch();
    }
    for (const timer of [...game.timers]) {
      timer.left -= dt;
      if (timer.left <= 0) {
        game.timers.splice(game.timers.indexOf(timer), 1);
        if (!game.over) timer.action();
      }
    }
    if (game.wait || game.done) return;
    game.time = Math.max(0, game.time - dt);
    if (game.time <= 0) timeUp();
  };

  dealRound();
  return game;
}
