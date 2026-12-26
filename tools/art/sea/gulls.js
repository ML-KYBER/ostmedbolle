import * as H from './hand.js';

const { C, INK, seeded, shape, soft, line, dot } = H;
const { oblong, move, sparkle } = H;

const VIEW = '0 0 120 160';
const BODY = '#FFFDF7';
const SHADE = '#DFE3EA';
const WING = '#B4BDCC';
const WING_DARK = '#97A1B6';
const TIP = '#3A3340';
const LEG = '#FFA9A0';
const BEAK = C.cheese;

const foot = x =>
  line(`M${x},128V152`, 6) +
  line(`M${x},128V152`, 2.8, LEG) +
  shape(`M${x - 6},150Q${x + 2},147 ${x + 8},151L${x + 15},158H${x - 9}Z`, LEG, 2.4) +
  line(`M${x},152l-3,5M${x + 4},152l3,5`, 1.4, INK, { opacity: '.45' });

const closedBeak = () =>
  shape('M82,47Q96,41 107,45Q114,49 110,58Q106,55 98,56Q90,59 83,58Z', BEAK, 2.6) +
  line('M85,52.500Q97,49 108,51.500', 1.8) +
  soft('M101,53Q108,52 109.500,55Q105,54 100.500,55.500Z', C.orangeDark) +
  oblong(89, 48.5, 2, 1.1, -14, C.cheeseDeep);

const eye = (x, y, lid = true) =>
  dot(x, y, 5.6, C.butterLight, { stroke: INK, 'stroke-width': '2.2' }) +
  dot(x + 1.6, y + 0.6, 2.7, INK) +
  dot(x + 0.8, y - 0.2, 0.9, '#FFFFFF') +
  (lid
    ? soft(
        `M${x - 6.4},${y - 0.8}Q${x - 6},${y - 7.4} ${x},${y - 7}Q${x + 6},${y - 7} ${x + 6.4},${y}Z`,
        BODY,
      ) + line(`M${x - 8},${y - 3.6}L${x + 7.6},${y - 0.2}`, 2.8)
    : line(`M${x - 8},${y - 8}L${x + 6},${y - 4.6}`, 2.8));

const torso =
  'M46,60Q30,70 25,92Q20,112 8,126Q26,132 42,128Q62,136 82,122Q98,106 93,84Q90,68 81,60Z';

const standing = () =>
  foot(48) +
  foot(66) +
  shape('M30,104Q14,116 2,131Q20,134 38,122Z', TIP, 2.8) +
  dot(12, 127, 2, BODY) +
  dot(21, 126, 1.8, BODY) +
  shape(torso, BODY, 3.2) +
  soft('M42,126Q61,133.500 80.500,120.500Q96,105 91.500,84Q87,110 42,126Z', SHADE);

const wingFolded = () =>
  shape('M46,72Q26,82 18,108Q14,120 8,127Q28,128 44,116Q62,102 60,80Q55,70 46,72Z', WING, 2.8) +
  soft(
    'M20,110Q30,116 44,106Q55,96 58.500,82Q62,101 43,115Q29,126 11,126Q16,119 20,110Z',
    WING_DARK,
  ) +
  line('M27,98Q36,102 47,95M23,108Q32,112 43,106', 2, INK, { opacity: '.38' }) +
  line('M47,77Q35,83 28,95', 2.6, '#D3DAE4');

const head = () =>
  shape('M44,62Q36,46 45,34Q55,23 70,27Q85,32 86,48Q87,58 82,66Q64,76 44,62Z', BODY, 3.2) +
  soft('M45,63Q64,73 81,65Q86,58 85,50Q80,62 45,63Z', SHADE) +
  line('M50,30l-5,-6M56,27l-2,-7', 2.6);

const sitting = () =>
  standing() +
  wingFolded() +
  head() +
  closedBeak() +
  eye(70, 44) +
  soft('M56,53q6,4 12,2l-6,4Z', '#FFB9A8', { opacity: '.6' }) +
  line('M78,78Q86,84 86,96', 2.6, SHADE);

const screaming = () =>
  standing() +
  wingFolded() +
  shape('M52,70Q38,58 43,42Q50,28 66,30Q82,34 85,48Q88,60 82,70Q66,78 52,70Z', BODY, 3.2) +
  soft('M53,71Q67,76 81,69Q86,60 84.500,50Q79,66 53,71Z', SHADE) +
  shape('M74,37Q84,24 101,18Q109,17 109,25Q99,32 88,45Z', BEAK, 2.6) +
  shape('M84,56Q98,56 110,62Q113,68 105,69Q92,70 81,64Z', BEAK, 2.6) +
  shape('M88,44Q82,50 84,57Q96,57 105,61Q96,52 100,34Q93,38 88,44Z', C.redDark, 2.4) +
  shape('M86,54Q94,49 101,55Q99,58.500 88,57Z', '#FF9A8E', 1.8) +
  soft('M101,66Q107,65 109,65.500Q107,68 101,67.500Z', C.orangeDark) +
  line('M52,45L66,50M53,54L66,50', 3) +
  line('M49,33l-6,-4M54,29l-4,-6', 2.6) +
  line('M112,38l7,-4M113,48h6M111,28l5,-7', 3, C.orange);

const flyBody = () =>
  shape('M20,92L4,88L2,99L12,104L6,111L24,108Z', BODY, 2.8) +
  shape(
    'M18,92Q32,80 58,80Q76,80 84,74Q98,66 107,76Q113,86 105,95Q98,103 84,107Q50,118 22,107Q13,100 18,92Z',
    BODY,
    3,
  ) +
  soft(
    'M22,105.500Q50,116 84,105.500Q97,101.500 104,94Q108,89 108,84Q98,97 78,99Q46,104 20,100Z',
    SHADE,
  ) +
  line('M60,111L44,116M66,110L52,117', 5) +
  line('M60,111L44,116M66,110L52,117', 2.2, LEG);

const flyHead = () =>
  shape('M106,79L117,82Q121,86 116,91L105,90Z', BEAK, 2.4) +
  line('M107,85.500L116,86.500', 1.6) +
  dot(98, 79, 4.4, C.butterLight, { stroke: INK, 'stroke-width': '2' }) +
  dot(99.3, 79.6, 2.1, INK) +
  soft('M93,78Q94,73 98,73.500Q103,74 103,79Z', BODY) +
  line('M92,76L103.500,79', 2.4);

const wingUp = (tone, dx, far) =>
  move(
    dx,
    0,
    shape('M40,86Q34,62 16,42Q6,32 10,24Q24,28 40,42Q62,60 72,86Q56,94 40,86Z', tone, 2.8) +
      soft('M10,24Q24,28 35,37.500L24,49.500Q20,45.500 16,42Q6,32 10,24Z', TIP) +
      dot(16, 31, 2, BODY) +
      dot(23, 37, 1.8, BODY) +
      (far
        ? ''
        : line('M33,58Q46,66 60,82M42,74Q50,78 55,86', 2, INK, { opacity: '.35' }) +
          line('M40,46Q56,60 64,76', 2.6, '#D3DAE4')),
  );

const wingDown = (tone, far) =>
  shape('M40,86Q38,112 24,130Q18,140 24,146Q38,142 50,126Q66,108 72,86Q56,78 40,86Z', tone, 2.8) +
  soft('M24,146Q38,142 47,130L33,119Q29,124 24,130Q18,140 24,146Z', TIP) +
  dot(28, 138, 2, BODY) +
  dot(36, 131, 1.8, BODY) +
  (far ? '' : line('M42,110Q52,104 60,92M40,98Q48,96 54,88', 2, INK, { opacity: '.35' }));

const flyingUp = () => wingUp('#D3DAE4', 26, true) + flyBody() + flyHead() + wingUp(WING, 0, false);

const flyingDown = () =>
  `<g transform="translate(20 -8)">${wingDown('#D3DAE4', true)}</g>` +
  move(0, -8, flyBody() + flyHead() + wingDown(WING, false));

const thief = () => {
  const r = seeded(6803);
  const gold = [
    ['#F0AE55', '#FFC93F'],
    ['#E0AA72', '#F2B233'],
    ['#FFB43F', '#FFE27F'],
    ['#FFE0A6', '#FFF6C8'],
    ['#B47A3E', '#C97A12'],
  ].reduce((art, [from, to]) => art.split(from).join(to), H.facelessBun(r, 62, 151, 58));
  return (
    move(
      0,
      -14,
      wingUp('#D3DAE4', 26, true) +
        flyBody().replace(/<path d="M60,111L44,116.*$/s, '') +
        flyHead() +
        wingUp(WING, 0, false),
    ) +
    gold +
    line('M54,96V108M70,95V107', 6) +
    line('M54,96V108M70,95V107', 2.8, LEG) +
    line('M54,108l-5,7M54,108l1,8M54,108l6,6M70,107l-5,7M70,107l1,8M70,107l6,6', 4.6) +
    line('M54,108l-5,7M54,108l1,8M54,108l6,6M70,107l-5,7M70,107l1,8M70,107l6,6', 1.8, LEG) +
    sparkle(104, 122, 8, C.butterLight, 1.8) +
    sparkle(18, 136, 6, C.butterLight, 1.8) +
    sparkle(110, 146, 5, C.cream, 1.6)
  );
};

export default [
  ['maage-sid', VIEW, sitting, false],
  ['maage-flyv-1', VIEW, flyingUp, false],
  ['maage-flyv-2', VIEW, flyingDown, false],
  ['maage-skrig', VIEW, screaming, false],
  ['maage-bolle', VIEW, thief, false],
];
