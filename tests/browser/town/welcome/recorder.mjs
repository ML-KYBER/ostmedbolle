/** Notes where everything is in every frame, from the moment the quay is shown. */
export const record = page =>
  page.addInitScript(() => {
    const seen = [];
    window.walkSeen = seen;
    const box = name => document.querySelector(name)?.getBoundingClientRect();
    const note = () => {
      requestAnimationFrame(note);
      const { classList } = document.documentElement;
      if (!classList.contains('velk-klar') && !seen.length) return;
      const [walker, door, wall, sign] = [
        '.bollenaut',
        '.univers-kort a.uk.port',
        '.velk-port .velk-mur',
        '.velk-skilt',
      ].map(box);
      const crest = document.querySelector('main > .logo');
      const middle = walker.left + walker.width / 2;
      seen.push({
        time: document.timeline.currentTime,
        left: walker.left,
        right: walker.right,
        top: walker.top,
        middle,
        feet: walker.bottom - box('.gade-jord').top,
        world: middle - door.left - door.width / 2,
        house:
          walker.width /
          getComputedStyle(document.querySelector('.gade')).getPropertyValue('--figur'),
        past: Boolean(wall) && middle > wall.left + wall.width / 2,
        open: Boolean(document.querySelector('.velk-kaj.aaben')),
        walks: document.querySelector('.bollenaut').classList.contains('gaar'),
        asked: Boolean(document.querySelector('.dialogue-knap[data-valg=nej]')),
        welcome: classList.contains('velkomst'),
        crest: Number(getComputedStyle(crest).opacity),
        // The board with the name fills the sign from 0.44 to 0.58 of its height.
        covered:
          Boolean(sign) &&
          sign.left + sign.width * 0.18 < crest.getBoundingClientRect().right &&
          sign.left + sign.width * 0.82 > crest.getBoundingClientRect().left &&
          sign.top + sign.height * 0.44 < crest.getBoundingClientRect().bottom,
      });
    };
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(note));
  });

export const recorded = page =>
  page.evaluate(() => ({ frames: window.walkSeen, width: innerWidth }));

const between = frames =>
  frames.slice(1).map((frame, i) => ({
    forward: (frame.world - frames[i].world) / frame.house,
    across: Math.abs(frame.middle - frames[i].middle) / frame.house,
    seconds: (frame.time - frames[i].time) / 1000,
    pixel: 1 / frame.house,
    welcome: frame.welcome,
  }));

const FASTEST = 2;

/** What holds for every way in, also when he runs. */
export const staysOnThePath = ({ frames, width }, check) => {
  const inside = frames.slice(frames.findIndex(({ left }) => left >= 0));
  const feet = frames.map(frame => frame.feet);
  const steps = between(frames);
  const back = Math.min(...steps.map(({ forward, pixel }) => forward / pixel));
  check('he starts outside the left edge', frames[0].right <= 0, frames[0]);
  const lost = inside.find(({ left, right, top }) => left < -1 || right > width + 1 || top < 0);
  check('he never leaves the screen', inside.length > 5 && !lost, lost);
  const drop = Math.max(...feet) - Math.min(...feet);
  check('his feet stay on the ground', drop <= 2, drop);
  check('he never walks back', back >= -1.5, back);
  check('nobody walks through a closed barrier', !frames.some(({ past, open }) => past && !open));
  const last = frames.at(-1);
  check('he ends on his spot in the town', Math.abs(last.world) <= 6 && !last.welcome, last);
};

/** And what holds when nobody hurries him. */
export const walksCalmly = ({ frames }, check) => {
  const jumps = between(frames).filter(
    ({ forward, across, seconds, pixel }) =>
      Math.max(forward, across) > FASTEST * seconds + 3 * pixel,
  );
  check('no jump on the way, nor into the town', !jumps.length, jumps.slice(0, 3));
  const asked = frames.findIndex(frame => frame.asked);
  if (asked >= 0) check('he is asked when he stands still', !frames[asked].walks);
  const hidden = frames.filter(({ covered, crest }) => covered && crest > 0.25);
  check('the crest never lies on the name of the town', !hidden.length, hidden[0]);
  const turns = frames.filter(
    ({ crest }, i) => i && crest > 0.5 !== frames[i - 1].crest > 0.5,
  ).length;
  check('the crest goes and comes once at most', turns === 0 || turns === 2, turns);
};
