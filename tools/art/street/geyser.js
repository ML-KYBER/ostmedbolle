import { ABYSS_ROCK, ABYSS_STONE, FONDUE_HOT, fondueJet } from './abyss.js';
import { piece } from './host.js';
import { BARK, INK, WOOD } from './paint.js';
import { EMBER, GLOW } from './shadowland.js';
import {
  curve,
  dot,
  drawn,
  line,
  oval,
  plate,
  ring,
  seeded,
  shape,
  soft,
  wobble,
} from './shapes.js';
import { blob } from './townsfolk.js';

export const abyssSign = (ground = 214) => {
  const r = seeded(257);
  return (
    shape(blob(70, ground, 34, 9, 3, r), ABYSS_STONE, 2.6) +
    line(`M70,${ground - 2}L70,40`, 10) +
    line(`M70,${ground - 2}L70,40`, 5.6, WOOD) +
    line(`M67,${ground - 14}L66,60`, 1.6, BARK, { opacity: '.5' }) +
    plate(
      drawn(
        [
          [8, 32],
          [110, 28],
          [134, 66],
          [110, 104],
          [8, 100],
        ],
        r,
        18,
        1,
      ),
      WOOD,
      r,
      3.4,
    ) +
    line('M14,46Q60,42 104,44M14,88Q60,92 104,88', 1.6, BARK, { opacity: '.45' }) +
    dot(16, 40, 2.4, INK) +
    dot(16, 92, 2.4, INK) +
    dot(104, 38, 2.4, INK) +
    dot(104, 94, 2.4, INK) +
    line('M70,24L70,40', 4) +
    ring(70, 20, 6, EMBER, 2.4) +
    dot(70, 20, 14, EMBER, { opacity: '.25' })
  );
};

export const geyser = () => {
  const r = seeded(263);
  return (
    piece('1', fondueJet(r, 80, 398, 330, 22)) +
    piece('2', fondueJet(r, 80, 398, 210, 30)) +
    piece('3', fondueJet(r, 80, 398, 64, 38)) +
    shape(
      drawn(
        [
          [8, 420],
          [20, 398],
          [44, 388],
          [116, 388],
          [140, 398],
          [152, 420],
        ],
        r,
        12,
        1,
      ),
      ABYSS_ROCK,
      3.4,
    ) +
    shape(curve(wobble(oval(80, 394, 44, 9, 22), r, 0.8)), FONDUE_HOT, 3) +
    soft(curve(wobble(oval(78, 393, 26, 4.5, 18), r, 0.6)), GLOW) +
    line('M30,410L44,404L40,416M118,404L130,412', 2.2, EMBER)
  );
};
