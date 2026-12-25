import { calendarOpen } from './christmas.js';
import { currentStop } from './street.js';

const GREETED = 'bmo-holger-hej';
const NEXT = 'bmo-holger';
const WAIT_MS = 900;
const HELLO = 'Nå, der har vi en ny i byen! Jeg hedder Holger. Vil du have et godt råd?';
const CALENDAR =
  'Leder du efter julekalenderen? Tårnet har taget dens plads, men lågerne er her endnu. Skal jeg vise vej?';

const read = key => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

const tipsFor = touch => [
  touch
    ? 'Swipe opad på gaden for at hoppe. Nogle oste hænger så højt, at du skal hoppe efter dem.'
    : 'Hop med mellemrumstasten. Nogle oste hænger så højt, at du skal hoppe efter dem.',
  'Den lyserøde kiosk sælger hatte for ost. Ja, hatte.',
  touch
    ? 'Swipe til siden for at gå, og tryk på en dør for at gå ind.'
    : 'Gå med piletasterne, og tryk Enter for at gå ind ad en dør.',
  'Slå mørk tilstand til nede i bunden, så bliver det nat i byen.',
  'Kortet bor inde i borgen. Gå ind ad den store port, så ser du alle byens boller på kortet.',
  'Kasinoet spiller ikke om penge. Kun om æren og en plads på listen.',
  'Under logoet kan du se, hvor du har været, og hvor mange oste du har samlet.',
  'Er du blevet træt af brosten? Forbi borgen lugter der af tang.',
  'Jeg har siddet her længe. Kom igen en dag, så har jeg måske noget nyt at fortælle.',
];

export function setupPark({ section, busy, coarse }) {
  const friend = section.querySelector('.park-ven');
  if (!friend) return { dispose() {} };
  const index = [...section.querySelectorAll('.univers-kort .uk')].indexOf(friend);
  const tips = tipsFor(coarse.matches);
  const bubble = document.createElement('span');
  bubble.className = 'taeller-boble';
  bubble.setAttribute('aria-hidden', 'true');
  bubble.textContent = calendarOpen() ? 'Julekalenderen?' : 'Et godt råd?';
  friend.append(bubble);
  let talking = false;
  let timer = 0;
  let pending = null;
  let want = false;

  const tell = async auto => {
    if (talking) return;
    talking = true;
    try {
      const { openDialogue } = await import('../town/dialogue.js');
      if (auto && currentStop() !== index) return;
      const ask = (text, choices) =>
        (pending = openDialogue({ speaker: 'Holger', portrait: 'holger', text, choices }));
      if (!read(GREETED)) {
        let heard = false;
        const mark = () => (heard = true);
        document.addEventListener('dialogue:open', mark);
        const answer = await ask(HELLO, [
          { id: 'ja', label: 'Ja tak' },
          { id: 'nej', label: 'Nej tak' },
        ]);
        document.removeEventListener('dialogue:open', mark);
        if (!heard) return;
        write(GREETED, '1');
        if (answer !== 'ja') return;
      } else if (calendarOpen()) {
        const answer = await ask(CALENDAR, [
          { id: 'jul', label: 'Vis vej' },
          { id: 'mere', label: 'Et andet råd' },
        ]);
        if (answer === 'jul') return location.assign('/jul/');
        if (answer !== 'mere') return;
      }
      let tip = Math.abs(parseInt(read(NEXT), 10) || 0) % tips.length;
      for (;;) {
        const last = tip === tips.length - 1;
        write(NEXT, String((tip + 1) % tips.length));
        const answer = await ask(
          tips[tip],
          last
            ? [{ id: 'tak', label: 'Tak' }]
            : [
                { id: 'mere', label: 'Et tip til' },
                { id: 'tak', label: 'Tak' },
              ],
        );
        if (answer !== 'mere') return;
        tip += 1;
      }
    } catch (error) {
    } finally {
      pending = null;
      talking = false;
    }
  };

  const settle = () => {
    const asked = want;
    want = false;
    if (currentStop() !== index || talking || busy()) return;
    if (document.documentElement.classList.contains('jagt')) return;
    if (asked) tell(false);
    else if (!read(GREETED)) tell(true);
  };
  const onClick = () => {
    clearTimeout(timer);
    if (talking) return;
    if (currentStop() === index) return tell(false);
    want = true;
    timer = setTimeout(settle, 1200);
  };
  const onStep = event => {
    const here = event.detail.index === index;
    if (!here && pending) pending.close();
    clearTimeout(timer);
    if (want || (here && !read(GREETED))) timer = setTimeout(settle, want ? 420 : WAIT_MS);
  };
  friend.addEventListener('click', onClick);
  section.addEventListener('gade:skridt', onStep);

  return {
    dispose() {
      clearTimeout(timer);
      friend.removeEventListener('click', onClick);
      section.removeEventListener('gade:skridt', onStep);
      bubble.remove();
    },
  };
}
