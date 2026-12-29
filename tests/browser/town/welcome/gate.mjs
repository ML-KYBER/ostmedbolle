import { asked } from './common.mjs';

// Where the board with the town's name lies in its drawing (tools/art/arrival/town-gate.js).
const BOARD = { left: 108 / 600, right: 492 / 600, top: 288 / 660, bottom: 386 / 660 };

const lookAt = page =>
  page.evaluate(board => {
    const all = name => [...document.querySelectorAll(name)].map(n => n.getBoundingClientRect());
    const [walker] = all('.bollenaut');
    const [counter] = all('.velk-taeller');
    const [box] = all('.dialogue');
    const [name] = all('.dialogue-navn');
    const [ground] = all('.gade-jord');
    const [sign] = all('.velk-skilt');
    const [wall] = all('.velk-port .velk-mur');
    const crest = document.querySelector('main > .logo');
    const body = document.querySelector('.dialogue-krop');
    const portrait = document.querySelector('.dialogue-medalje');
    const [yes, no] = all('.dialogue-knap');
    const within = part => part.left >= 0 && part.right <= innerWidth && part.top >= 0;
    const text = {
      left: sign.left + sign.width * board.left,
      right: sign.left + sign.width * board.right,
      top: sign.top + sign.height * board.top,
      bottom: sign.top + sign.height * board.bottom,
    };
    return {
      seen: [walker, counter, ...all('.velk-bom')].every(within),
      clear: [walker, counter].every(part => part.bottom <= name.top + 1),
      feet: Math.round(walker.bottom - ground.top),
      middle: Math.round(wall.left + wall.width / 2 - innerWidth / 2),
      sign: within(text) && text.bottom <= walker.top,
      crest:
        getComputedStyle(crest).opacity === '0' || crest.getBoundingClientRect().bottom <= text.top,
      barrier: !document.querySelector('.velk-kaj').classList.contains('aaben'),
      same: Math.abs(yes.width - no.width) < 1 && Math.abs(yes.height - no.height) < 1,
      focus: document.activeElement === document.querySelector('.dialogue'),
      portrait: Boolean(portrait) && getComputedStyle(portrait).display !== 'none',
      scrolls: body.scrollHeight > body.clientHeight + 1,
      wide: document.documentElement.scrollWidth - innerWidth,
      below: Math.round(innerHeight - box.bottom),
      words: document.querySelector('.dialogue').textContent,
      height: innerHeight,
    };
  }, BOARD);

/** He stands at the gate and is asked: everything of it is seen, and nothing is sent. */
export const asksAtTheGate = async (page, check) => {
  await asked(page);
  const gate = await lookAt(page);
  check('he, the barrier and Tælleren are seen whole', gate.seen, gate);
  check('they stand clear of the box', gate.clear, gate);
  check('his feet are on the ground', gate.feet > 0 && gate.feet < 24, gate.feet);
  check('the gate is in the middle', Math.abs(gate.middle) <= 2, gate.middle);
  // On a phone on its side there is no room for the sign, and there it is off the screen.
  if (gate.height > 480) check('the sign can be read', gate.sign && gate.crest, gate);
  check('the barrier is down', gate.barrier);
  check('two answers of the same size, none in focus', gate.same && gate.focus, gate);
  check(
    'the words of the card',
    ['Må vi tælle med?', 'Ja tak', 'Nej tak', 'Læs mere'].every(word => gate.words.includes(word)),
    gate.words,
  );
  check('he is not there twice', !gate.portrait);
  check('the whole question without scrolling', !gate.scrolls, gate);
  check('no sideways overflow', gate.wide <= 0, gate.wide);
  check('the box lies at the bottom', gate.below >= 0 && gate.below < 40, gate.below);
  check('nothing is sent before the answer', page.counted.length === 0, page.counted);
};
