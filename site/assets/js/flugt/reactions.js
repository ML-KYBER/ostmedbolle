import { addCheese } from '../cheese/bank.js';
import { randomBetween } from '../core/random.js';
import { camera, kick, screenX, screenY } from './camera.js';
import { announceZone, fly, say, spawn } from './effects.js';

const ZONES = ['Glødegrotten', 'Fonduefloden', 'Flagermusehulen', 'Ostekernen'];
const CREAM = '#F9F3E8';
const CHEESE = '#FFB43F';

const abovePlayer = game => ({ x: screenX(game.x), y: screenY(game.y + 0.5) });

const REACTIONS = {
  jump({ game, hud, sound, still, squashFrom }) {
    squashFrom('stretch', 1);
    sound.hop();
    if (!still) spawn('dust', game.x - 0.15, 0, { vx: -1.2, scale: 0.8 });
    if (hud.hinting === 'jump') hud.hint('');
  },
  land({ game, sound, still, squashFrom }, impact) {
    squashFrom('squash', Math.max(0.25, impact));
    spawn('dust', game.x - 0.1, 0, { vx: -1.6, scale: 0.7 + impact * 0.5 });
    if (!still && impact > 0.45) spawn('dust', game.x + 0.25, 0, { vx: 1, scale: 0.6 });
    if (impact > 0.7 && !still) kick(5);
    sound.tone('sine', 150, 70, 0.09, 0.08 + impact * 0.22);
  },
  puff({ game, hud, pose, sound }) {
    pose.flame = 0.14;
    spawn('puff', game.x - 0.32, game.y + 0.3, { vx: -2.6, vy: -1.4, scale: 0.9 });
    sound.puff();
    if (hud.hinting === 'fly') hud.hint('');
  },
  geyser(play) {
    const { game, hud, geysers, sound } = play;
    const under = lake => game.x >= lake.x0 - 0.1 && game.x <= lake.x1;
    const lake = game.lakes.find(under) || { x0: game.x };
    geysers.push({ x: lake.x0 + 0.6, t: 0, life: 0.8, tall: 1 });
    sound.whoosh();
    if (!play.firstLake) return;
    play.firstLake = false;
    hud.hint('fly');
  },
  shore({ game, sound }) {
    sound.sputter();
    spawn('puff', game.x - 0.3, game.y + 0.3, { vx: -1.5, vy: -0.6, scale: 0.6 });
  },
  slice({ hud, sound }, x, y, streak) {
    addCheese(1, 'flugt');
    fly(screenX(x) + camera.shakeX, screenY(y) + camera.shakeY, hud.target, () => hud.add(1));
    spawn('spark', x, y, { scale: 1.2 });
    sound.pling(streak);
  },
  near({ game, hud, sound }) {
    addCheese(1, 'flugt');
    const at = abovePlayer(game);
    say('Tæt på!', at.x, at.y - 1.3 * camera.u, CREAM, 0.5);
    say('+1', at.x + 0.9 * camera.u, at.y - 0.5 * camera.u, CHEESE, 0.45);
    hud.add(1);
    sound.tone('triangle', 1320, 1760, 0.1, 0.12);
  },
  zone({ game, hud, sound }, zone) {
    addCheese(5, 'flugt');
    announceZone(ZONES[zone] || '');
    const at = abovePlayer(game);
    say('+5', at.x + 0.6 * camera.u, at.y - 1.1 * camera.u, CHEESE, 0.6);
    hud.add(5);
    sound.gong();
  },
  crash(play) {
    const { game, hud, sound, still } = play;
    play.crashX = game.x;
    sound.crash();
    if (!still) {
      kick(14);
      if (navigator.vibrate) navigator.vibrate(30);
    }
    for (let i = 0; i < (still ? 4 : 12); i++)
      spawn('crumb', game.x, game.y + 0.6, {
        vx: randomBetween(-3, 4),
        vy: randomBetween(2, 7),
        spin: randomBetween(-9, 9),
      });
    if (hud.hinting) hud.hint('');
  },
};

export const react = (name, args, play) => REACTIONS[name]?.(play, ...args);

export const cheerRecord = ({ game, sound }) => {
  sound.fanfare();
  const at = abovePlayer(game);
  say('Ny rekord!', at.x + 1.2 * camera.u, at.y - 1.8 * camera.u, CREAM, 0.6);
};
