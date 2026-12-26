import { RADIO, STEER } from '../game/lines.js';
import { isDone, isTold, tell } from '../game/state.js';

export const createStory = ({ radio, hud, used }) => {
  const now = { time: 0, moved: 0, lit: 0, animal: null };
  const coarse = matchMedia('(pointer: coarse)').matches;

  const cues = [
    { key: 'radio-foerst', line: RADIO.first, due: () => now.time > 0.8 },
    { key: 'styr', line: coarse ? STEER.touch : STEER.mouse, due: () => now.time > 1.2 },
    { key: 'mod-fyr', line: RADIO.toFyr, due: () => now.moved > 55 && !isDone('fyr') },
    { key: 'kig', line: STEER.look, due: () => now.animal && now.moved > 90, pulse: 'kikkert' },
    { key: 'horn', line: STEER.horn, due: () => now.time > 45 && !used.horn, pulse: 'horn' },
    { key: 'skibe', line: RADIO.ships, due: () => now.lit > 14 },
    { key: 'kort', line: STEER.chart, due: () => now.lit > 26, pulse: 'kort' },
    { key: 'smoer', line: RADIO.butter, due: () => isDone('smoer') && now.time > 6 },
  ];

  return {
    start() {
      now.time = now.moved = 0;
      if (!isTold('styr')) hud.teach(coarse ? 'finger' : 'taster');
    },
    update(dt, { speed, animal, free }) {
      now.time += dt;
      now.moved += Math.abs(speed) * dt;
      now.animal = animal;
      if (now.moved > 26 && isTold('styr')) hud.teach(null);
      if (isDone('fyr')) now.lit += dt;
      if (radio.talking || !free) return;
      for (const { key, line, due, pulse } of cues) {
        if (!due() || !tell(key)) continue;
        radio.say(line);
        if (pulse) hud.pulse(pulse, true);
        return;
      }
    },
  };
};
