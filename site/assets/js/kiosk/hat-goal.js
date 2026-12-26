import { cheeseBank } from '../cheese/bank.js';
import { make, makeSymbol } from '../core/elements.js';
import { goalLine, nextHat, ownedHats } from './hats.js';

const READ_MS = 4200;
const RETRY_MS = 700;

const picture = (href, viewBox, className, place) =>
  makeSymbol(href, { viewBox, class: className, 'aria-hidden': 'true' }, place);

const named = hat => (hat.id === 'krone' ? 'kronen' : `en ${hat.name.toLowerCase()}`);
const within = (hat, bank) => (hat && bank >= hat.price ? hat : null);

export function setupHatGoal({ sprite, icon, busy, memory, say, go }) {
  const shop = document.querySelector('#kiosk');
  const mail = document.querySelector('#nyhed');
  const root = document.documentElement;
  const waiting = [];
  let seen = memory.read();
  let shown = cheeseBank();
  let dressed = null;
  let bought = false;
  let timer = 0;

  const block = make('div', 'by-maal');
  const count = make('span', '');
  const amount = make('p', 'by-din-ost');
  amount.append(picture(`${sprite}#ostskive`, '0 0 48 48', 'by-skive'), count);
  const line = make('p', 'by-naeste');
  const button = make('button', 'btn by-til-kiosk', 'Gå til Kiosken');
  button.type = 'button';
  button.addEventListener('click', go);
  block.append(amount, line, button);

  const remember = changes => (seen = memory.save(changes));
  const told = () => (Array.isArray(seen.til) ? seen.til : []);
  const know = hat => {
    if (hat && !told().includes(hat.id)) remember({ til: [...told(), hat.id] });
  };

  const blocked = () =>
    busy() ||
    root.classList.contains('jagt') ||
    (shop && !shop.hidden) ||
    (mail && !mail.hidden && !mail.classList.contains('vent'));

  const speak = () => {
    clearTimeout(timer);
    while (waiting.length && !waiting[0].holds()) waiting.shift();
    if (!waiting.length) return;
    if (blocked()) {
      timer = setTimeout(speak, RETRY_MS);
      return;
    }
    const { text, done } = waiting.shift();
    done?.();
    say(text, { calm: true, stay: READ_MS });
    if (waiting.length) timer = setTimeout(speak, RETRY_MS);
  };
  const tell = item => {
    if (waiting.some(other => other.text === item.text)) return;
    waiting.push(item);
    speak();
  };

  const wear = hat => {
    if (dressed === (hat?.id || null)) return;
    dressed = hat?.id || null;
    icon.querySelector('.by-hat')?.remove();
    if (hat)
      icon.append(
        picture(`${sprite}#hat-${hat.id}`, '11 -47 118 90', 'by-hat', {
          x: 0,
          y: -70,
          width: 140,
          height: 220,
        }),
      );
  };

  const refresh = bank => {
    shown = bank;
    count.textContent = `Din ost: ${bank}`;
    line.textContent = goalLine(bank);
    const hat = within(nextHat(), bank);
    if (hat && !told().includes(hat.id) && shop?.hidden)
      tell({
        text: `Du har ost nok til ${named(hat)} i Kiosken.`,
        holds: () => within(nextHat(), shown)?.id === hat.id && !told().includes(hat.id),
        done: () => {
          know(hat);
          remember({ ny: hat.id, hatte: 1 });
          refresh(shown);
        },
      });
    wear(hat && seen.ny === hat.id ? hat : null);
  };

  const onCheese = event => {
    const { change, source } = event.detail;
    if (source === 'hat' && change < 0) bought = true;
    if (source !== 'gade' || change < 1 || seen.hatte) return;
    tell({
      text: 'Ost bliver til hatte i Kiosken.',
      holds: () => !seen.hatte && !ownedHats().length && !within(nextHat(), cheeseBank()),
      done: () => remember({ hatte: 1 }),
    });
  };
  const onOpen = () => {
    waiting.length = 0;
    bought = false;
    remember({ ny: 0, hatte: 1 });
    wear(null);
  };
  const onShut = () => {
    const hat = nextHat();
    know(within(hat, cheeseBank()));
    if (!bought || !hat) return;
    bought = false;
    tell({ text: goalLine(cheeseBank()), holds: () => !root.classList.contains('jagt') });
  };
  const onSteal = () => {
    waiting.length = 0;
    bought = false;
  };
  const onHat = () => refresh(shown);

  document.addEventListener('cheese:change', onCheese);
  document.addEventListener('kiosk:open', onOpen);
  document.addEventListener('kiosk:closed', onShut);
  document.addEventListener('kiosk:theft', onSteal);
  document.addEventListener('hat:change', onHat);

  return {
    block,
    refresh,
    here: yes => (button.hidden = yes),
    words: () => (dressed ? `, nok til ${named(nextHat())}` : ''),
    dispose() {
      clearTimeout(timer);
      document.removeEventListener('cheese:change', onCheese);
      document.removeEventListener('kiosk:open', onOpen);
      document.removeEventListener('kiosk:closed', onShut);
      document.removeEventListener('kiosk:theft', onSteal);
      document.removeEventListener('hat:change', onHat);
      wear(null);
    },
  };
}
