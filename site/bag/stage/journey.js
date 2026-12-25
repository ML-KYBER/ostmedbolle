import { diveFrame, mixFrames } from './views.js';

const MOVE_SECONDS = 0.7;
const HOP_HEIGHT = 0.9;

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export const createJourney = ({ root, carrier, seats, lens, onLand }) => {
  let move = null;

  const fade = amount => root.style.setProperty('--dyk', amount.toFixed(3));

  const finish = () => {
    if (!move) return;
    const done = move;
    move = null;
    lens.aim(done.to);
    seats.sit(done.home);
    fade(1);
    root.classList.remove('flytter');
    done.resolve();
  };

  const dive = ({ from, out, back, to }, share) => {
    const isLeaving = share < 0.5;
    const part = ease(isLeaving ? share * 2 : (share - 0.5) * 2);
    if (!isLeaving && !move.hasSwapped) {
      move.hasSwapped = true;
      seats.sit(move.home);
    }
    lens.aim(isLeaving ? mixFrames(from, out, part) : mixFrames(back, to, part));
    fade(isLeaving ? 1 - part : part);
  };

  const hop = ({ from, to }, part) => {
    carrier.position.lerpVectors(from.position, to.position, part);
    carrier.position.y += Math.sin(Math.PI * part) * HOP_HEIGHT;
    carrier.rotation.x = from.pitch + (to.pitch - from.pitch) * part;
  };

  const glide = share => {
    const part = ease(share);
    lens.aim(mixFrames(move.from, move.to, part));
    if (move.hop) hop(move.hop, part);
  };

  return {
    finish,
    advance: dt => {
      if (!move) return false;
      move.clock += dt;
      const share = Math.min(1, move.clock / MOVE_SECONDS);
      if (move.dive) dive(move.dive, share);
      else glide(share);
      if (share >= 1) {
        const hasHopped = Boolean(move.hop);
        finish();
        if (hasHopped) onLand();
      }
      return true;
    },
    start: (target, isNewPage) =>
      new Promise(resolve => {
        const from = lens.frame;
        const to = target.frame;
        move = { clock: 0, from, to, home: target.home, resolve };
        if (isNewPage)
          move.dive = {
            from,
            out: diveFrame(from, target.page === 'board'),
            back: diveFrame(to, target.page !== 'board'),
            to,
          };
        else if (target.home !== seats.taken)
          move.hop = { from: seats.at(seats.taken), to: seats.at(target.home) };
        root.classList.add('flytter');
      }),
  };
};
