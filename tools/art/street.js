import fs from 'node:fs';
import path from 'node:path';
import { STREET_SPRITE, outputTo } from './paths.js';
import { abyssScene } from './street/abyss.js';
import { barrierParts, cheeseSlice } from './street/barrier.js';
import { bollenaut, leg } from './street/bollenaut.js';
import { bonfire, bonfireFlames, spark } from './street/bonfire.js';
import { castle } from './street/castle.js';
import { darkCastle } from './street/dark-castle.js';
import { heroldFigure, taellerFigure } from './street/figures.js';
import { bench, bike, bollard, lamp, mailbox, spruce } from './street/furniture.js';
import { abyssSign, geyser } from './street/geyser.js';
import { HATS } from './street/hats.js';
import { OPEN, drawHost, pieces, symbol } from './street/host.js';
import { leaf } from './street/house-parts.js';
import { INTROS } from './street/intro-cards.js';
import { kiosk } from './street/kiosk.js';
import { kit } from './street/kit.js';
import { castleGrounds, parkScene, pigeon } from './street/park.js';
import { burstA, burstB, catBarrel, partyHat, pennantFlag } from './street/party.js';
import { SEA_HATS } from './street/sea-hats.js';
import { netherScene } from './street/shadowland.js';
import { num, seeded } from './street/shapes.js';
import { daffodil, easterEgg, lentenBun, lentenTwigs } from './street/shrovetide.js';
import { cloud, moon, skyline, sun } from './street/sky.js';
import { holgerFigure, luluFigure, vogterFigure } from './street/townsfolk.js';

const townHouse = async name => {
  const { default: house } = await import(`./townhouses/${name}.js`);
  return { ...house, draw: (random, top) => house.draw(kit(), random, top) };
};

const houses = [
  await townHouse('boers'),
  await townHouse('galaksen'),
  await townHouse('taarnet'),
  await townHouse('indeks'),
  await townHouse('regnskab'),
  await townHouse('bydel'),
  await townHouse('bag'),
  await townHouse('horoskop'),
];

const extraHouses = [
  { ...(await townHouse('tek')), id2: 'h-tek' },
  { ...(await townHouse('kasino')), id2: 'h-kasino' },
];

const parts = houses.map(house => {
  const H = 400 + house.roof + house.head;
  return {
    id: house.id,
    H,
    svg: symbol(
      `hus-${house.id}`,
      320,
      H,
      drawHost(
        house.id,
        320,
        H,
        () => house.draw(seeded(house.seed), house.roof + house.head),
        Boolean(house.side),
      ),
    ),
  };
});

const extraParts = extraHouses.map(house => {
  const H = 400 + house.roof + house.head;
  if (house.side) OPEN.add(house.id2);
  return {
    id: house.id,
    H,
    svg: symbol(
      house.id2,
      320,
      H,
      drawHost(
        house.id,
        320,
        H,
        () => house.draw(seeded(house.seed), house.roof + house.head),
        Boolean(house.side),
      ),
    ),
  };
});

const castleArt = drawHost('borg', 960, 760, castle);
const kioskArt = drawHost('kiosk', 240, 420, kiosk);

const sprite = `<svg xmlns="http://www.w3.org/2000/svg">${[
  ...parts.map(p => p.svg),
  symbol('lygte', 60, 260, lamp()),
  symbol('cykel', 160, 100, bike()),
  symbol('baenk', 160, 90, bench()),
  symbol('pullert', 30, 70, bollard()),
  symbol('postkasse', 60, 120, mailbox()),
  symbol('gran', 120, 180, spruce()),
  symbol('sky-1', 200, 90, cloud(5)),
  symbol('sky-2', 200, 90, cloud(9)),
  symbol('sol', 120, 120, sun()),
  symbol('maane', 100, 100, moon()),
  symbol('skyline', 1600, 320, skyline()),
  symbol('bollenaut', 140, 150, bollenaut()),
  symbol('ben', 34, 50, leg()),
  symbol('doerblad', 64, 200, leaf()),
  symbol('h-borg', 960, 760, castleArt),
  ...extraParts.map(p => p.svg),
  symbol('h-kiosk', 240, 420, kioskArt),
  symbol('wimpel', 24, 32, pennantFlag()),
  symbol('festhat', 30, 44, partyHat()),
  symbol('fyrvaerk-a', 160, 160, burstA()),
  symbol('fyrvaerk-b', 160, 160, burstB()),
  symbol('tonde', 120, 150, catBarrel()),
  symbol('fastelavnsbolle', 40, 34, lentenBun()),
  symbol('fastelavnsris', 70, 150, lentenTwigs()),
  symbol('paaskelilje', 50, 90, daffodil(false)),
  symbol('paaskelilje-lukket', 50, 90, daffodil(true)),
  symbol('paaskeaeg', 28, 36, easterEgg()),
  symbol('baal', 170, 150, bonfire()),
  symbol('baal-ild', 170, 150, bonfireFlames()),
  symbol('gnist', 10, 10, spark()),
  symbol('taeller', 120, 160, taellerFigure()),
  symbol('herold', 120, 160, heroldFigure()),
  symbol('bom', 240, 160, barrierParts().post + '<g class="arm">' + barrierParts().arm + '</g>'),
  symbol('bom-post', 240, 160, barrierParts().post),
  symbol('bom-arm', 240, 160, barrierParts().arm),
  symbol('ostskive', 48, 48, cheeseSlice()),
  symbol('holger', 120, 160, holgerFigure()),
  symbol('lulu', 120, 160, luluFigure()),
  symbol('vogter', 120, 160, vogterFigure()),
  symbol('due', 40, 32, pigeon()),
  symbol('park', 600, 420, drawHost('park', 600, 420, parkScene)),
  symbol('borg-have', 320, 300, castleGrounds()),
  symbol('skygge', 900, 420, drawHost('skygge', 900, 420, netherScene)),
  symbol('h-skyggeborg', 960, 760, drawHost('skyggeborg', 960, 760, darkCastle)),
  symbol('afgrund', 1200, 420, drawHost('afgrund', 1200, 420, abyssScene)),
  symbol('flugt-skilt', 140, 220, abyssSign()),
  symbol('gejser', 160, 420, drawHost('gejser', 160, 420, geyser)),
  ...pieces.map(p => {
    const id = `tp-${p.host.id}-${p.name}`;
    if (p.host.open) OPEN.add(id);
    return p.box && p.box.up
      ? `<symbol id="${id}"${OPEN.has(id) ? ' overflow="visible"' : ''} viewBox="0 ${-p.box.up} ${p.host.w} ${p.host.h + p.box.up}">${p.content}</symbol>`
      : symbol(
          id,
          p.box && p.box.w ? p.box.w : p.host.w,
          p.box && p.box.h ? p.box.h : p.host.h,
          p.content,
        );
  }),
  ...[...HATS, ...SEA_HATS].map(
    hat => `<symbol id="hat-${hat.id}" viewBox="0 -70 140 220">${hat.draw()}</symbol>`,
  ),
  ...INTROS.map(([id, w, h, draw]) => symbol(`intro-${id}`, w, h, draw())),
].join('')}</svg>\n`;

const pieceKind = ({ up, w, h }) => {
  if (up) return 'op';
  return w ? `strip ${w}x${h}` : '';
};

if (import.meta.main) {
  const OUT = outputTo(STREET_SPRITE);
  fs.writeFileSync(OUT, sprite);
  console.log(path.basename(OUT), sprite.length, 'bytes');
  for (const p of [...parts, ...extraParts]) console.log(p.id, p.H, (p.H / 320).toFixed(4));
  console.log(pieces.map(p => `tp-${p.host.id}-${p.name}`).join(' '));
  for (const house of [...houses, ...extraHouses])
    if (house.side) console.log(house.id, 'side', house.side);
  for (const p of pieces)
    if (p.box && (p.box.o || p.box.at))
      console.log(
        `${p.host.id}-${p.name}`,
        p.box.o ? 'o' : 'at',
        (p.box.o || p.box.at).map(num).join(','),
        pieceKind(p.box),
      );
}
export {
  INK,
  CREAM,
  PAPER,
  CHEESE,
  ORANGE,
  ORANGE_DARK,
  BARK,
  WOOD,
  CRUST,
  GLASS,
} from './street/paint.js';
export { RED, poly } from './street/castle-kit.js';
export { EMBER, GLOW, glowLine, ember } from './street/shadowland.js';
export {
  ABYSS_ROCK,
  ABYSS_DEEP,
  ABYSS_STONE,
  ABYSS_EDGE,
  FONDUE_HOT,
  fondueJet,
} from './street/abyss.js';
export {
  num,
  seeded,
  curve,
  wobble,
  oval,
  star,
  drawn,
  box,
  rect,
  arch,
  shape,
  soft,
  tint,
  line,
  dot,
  ring,
  sparkle,
  plate,
} from './street/shapes.js';
export { blob } from './street/townsfolk.js';
export { bun } from './street/bun.js';
export { cheeseSlice } from './street/barrier.js';
export { HAT, HATS } from './street/hats.js';
export { SEA, SEA_HATS } from './street/sea-hats.js';
