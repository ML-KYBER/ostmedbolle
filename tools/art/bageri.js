'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '../..');
const G = require(path.join(ROOT, 'tools/art/gade.js'));
const OUT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'site/bag/bageri.svg');

const COLOURS = {
  wall: '#F9D7B5',
  grout: '#E8DCC2',
  salmon: '#FF8F67',
  salmonLight: '#FFC9A3',
  tile: '#D2693F',
  tileLight: '#E5875A',
  moon: '#FFE9A8',
  glow: '#FFD84A',
  enamel: '#2E7D5B',
  enamelDark: '#1F5A41',
  loaf: '#EFAE45',
  loafDark: '#C97A1C',
  loafPale: '#F3E2C6',
  loafLight: '#FFE9A8',
  glass: '#DDEFF8',
  jam: '#D63A3A',
  iron: '#8C93A0',
  ironDark: '#5E6573',
  ironLight: '#C3C8D2',
  ember: '#FF8A3D',
  dark: '#2A1C14',
  cavity: '#63483A',
  woodLight: '#C99A6A',
  woodDark: '#8F5426',
  board: '#E6A25C',
  sky: '#7CC8F2',
  sack: '#F3E6CF',
  cheeseDark: '#E89A1E',
  night: '#1B2446',
  cap: '#FFFDF7',
  capShade: '#E9DFCF',
};

const main = async () => {
  const plan = await import(pathToFileURL(path.join(ROOT, 'site/bag/stage/set-plan.js')).href);
  const context = { ...COLOURS, clock: plan.CLOCK, dial: plan.DIAL, boardPageY: plan.BOARD_PAGE_Y };
  const room = require('./bageri-rum.js')(G, context);
  const board = require('./bageri-braet.js')(G, context);
  const people = require('./bageri-folk.js')(G, context);
  const part = (id, content) => `<g id="${id}">${content}</g>`;
  const hands = board.clockHands();
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg"><defs>' +
    part('rum-bag', room.back()) +
    part('rum-midt', room.mid()) +
    part('rum-for', room.front()) +
    part('braet', board.boardPage()) +
    part('ur-time', hands.hour) +
    part('ur-minut', hands.minute) +
    part('ovn-viser', hands.pointer) +
    people.POSES.map(pose => part(`bager-${pose}`, people.baker(pose))).join('') +
    part('laerling-ben', people.apprenticeLegs()) +
    people.POSES.map(pose => part(`laerling-${pose}`, people.apprentice(pose))).join('') +
    [...G.HATS, ...G.SEA_HATS].map(hat => part(`hat-${hat.id}`, hat.draw())).join('') +
    '</defs></svg>\n';
  fs.writeFileSync(OUT, svg);
  console.log(`${path.relative(process.cwd(), OUT)}: ${svg.length} bytes`);
};

main();
