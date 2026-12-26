import { tieLastWord } from '../../../assets/js/core/text.js';
import {
  SHARE_ICON,
  createBunImage,
  createButton,
  createElement,
  createExternalLink,
  createIcon,
  formatDistance,
} from '../core/helpers.js';
import { settingsBlock, suggestionForm } from './route-forms.js';

const UP_ICON = 'M6 14.5l6-6 6 6';
const DOWN_ICON = 'M6 9.5l6 6 6-6';
const REMOVE_ICON = ['M7 7l10 10', 'M17 7 7 17'];
const FLY_ICON = ['M4 13.5 20 5l-4.5 14-3.5-5.5z', 'M12 13.5 20 5'];

const flyButton = (className, handlers) => {
  const button = createButton(className);
  button.append(createIcon(...FLY_ICON), 'Flyv ruten');
  button.addEventListener('click', handlers.fly);
  return button;
};

export const clockText = minutes => {
  const day = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(day / 60);
  const minute = day % 60;
  return `kl.\u00a0${hour}.${String(minute).padStart(2, '0')}`;
};

const closingText = minutes =>
  minutes % 60 ? clockText(minutes) : `kl.\u00a0${Math.floor(minutes / 60) % 24}`;

const durationText = minutes => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}\u00a0min`;
  return rest ? `${hours}\u00a0t ${rest}\u00a0min` : `${hours}\u00a0t`;
};

const statusText = check => {
  if (check.kind === 'aaben') return `åbent til\u00a0${closingText(check.closes)}`;
  if (check.kind === 'lukker') return `lukker ${closingText(check.closes)}, mens du er\u00a0der`;
  if (check.kind === 'lukket') return 'lukket, når du\u00a0kommer';
  return 'åbningstider\u00a0ukendt';
};

export const visitText = visit => `${clockText(visit.arrival)}, ${statusText(visit.check)}`;

const legText = leg =>
  leg.metres == null
    ? 'For langt at gå'
    : tieLastWord(`${leg.minutes}\u00a0min gang, ${formatDistance(leg.metres)}`);

const iconButton = (paths, label, onClick, disabled) => {
  const button = createButton('rute-ikon');
  button.append(createIcon(...[].concat(paths)));
  button.setAttribute('aria-label', label);
  button.disabled = disabled;
  button.addEventListener('click', onClick);
  return button;
};

const stopRow = (visit, position, count, handlers) => {
  const { place, index } = visit.stop;
  const row = createElement('li', 'rute-stop');
  const number = createElement('span', 'rute-nr', String(position + 1));
  number.setAttribute('aria-hidden', 'true');
  const name = createButton('rute-sted');
  name.append(createElement('b', null, place.navn));
  name.addEventListener('click', e => handlers.openPlace(index, e.detail === 0));
  const when = createElement('small', `rute-tid ${visit.check.kind}`);
  when.append(visitText(visit));
  const text = createElement('div', 'rute-tekst');
  text.append(name, when);
  const tools = createElement('div', 'rute-flyt');
  tools.append(
    iconButton(UP_ICON, `Flyt ${place.navn} op`, () => handlers.move(index, -1), position === 0),
    iconButton(
      DOWN_ICON,
      `Flyt ${place.navn} ned`,
      () => handlers.move(index, 1),
      position === count - 1,
    ),
    iconButton(REMOVE_ICON, `Fjern ${place.navn} fra ruten`, () => handlers.remove(index), false),
  );
  row.append(number, createBunImage(place.bun, 40, 28), text, tools);
  return row;
};

const legRow = (leg, className = 'rute-ben') => {
  const row = createElement('li', className);
  row.append(createElement('span', null, legText(leg)));
  return row;
};

export const summaryText = plan =>
  tieLastWord(
    `${plan.visits.length} ${plan.visits.length === 1 ? 'bolle' : 'boller'}, ${tieLastWord(formatDistance(plan.metres))}, ${plan.walkingMinutes}\u00a0min gang`,
  );

const planList = (model, handlers) => {
  const { plan, settings } = model;
  const list = createElement('ol', 'rute-liste');
  if (model.startLabel) {
    const start = createElement('li', 'rute-start');
    start.append(createElement('span', null, model.startLabel));
    list.append(start);
  }
  plan.visits.forEach((visit, i) => {
    const leg = plan.legs[i];
    if (i > 0 || model.startLabel) list.append(legRow(leg));
    list.append(stopRow(visit, i, plan.visits.length, handlers));
  });
  if (plan.endLeg && model.endLabel) {
    list.append(legRow(plan.endLeg));
    const end = createElement('li', 'rute-start');
    end.append(createElement('span', null, model.endLabel));
    list.append(end);
  }
  if (settings.manual && plan.visits.length > 2) {
    const best = createButton('rute-bedst', 'Find bedste rækkefølge');
    best.addEventListener('click', handlers.bestOrder);
    const item = createElement('li', 'rute-start');
    item.append(best);
    list.append(item);
  }
  return list;
};

const actionsBlock = (model, handlers) => {
  const block = createElement('div', 'mere rute-knapper');
  model.links.forEach((href, i) =>
    block.append(
      createExternalLink(i ? 'ig' : 'ig rute-afsted', i ? 'Fortsæt ruten' : 'Start ruten', href),
    ),
  );
  if (model.canFly) block.append(flyButton('ig del rute-flyv', handlers));
  const share = createButton('ig del rute-del');
  share.append(createIcon(...SHARE_ICON), 'Del ruten');
  share.addEventListener('click', () => handlers.share(share));
  const clear = createButton('ig del rute-ryd', 'Ryd ruten');
  clear.addEventListener('click', handlers.clear);
  block.append(share, clear);
  return block;
};

const notes = model => {
  const items = [];
  if (model.plan && !model.plan.reachable)
    items.push(
      'Der er for langt at gå mellem nogle af stederne. Fjern et sted, eller start et andet sted.',
    );
  if (model.plan?.problems)
    items.push(
      model.plan.problems === 1
        ? 'Et sted er lukket, når du kommer. Prøv en anden tid eller rækkefølge.'
        : `${model.plan.problems} steder er lukket, når du kommer. Prøv en anden tid eller rækkefølge.`,
    );
  if (model.links.length > 1)
    items.push('Google Maps tager højst fem punkter ad gangen på mobilen, så ruten er delt i to.');
  if (model.message) items.push(model.message);
  return items.map(text => createElement('p', 'rute-note', tieLastWord(text)));
};

export const renderRouteCard = (model, handlers) => {
  const card = createElement('div', 'rute');
  const header = createElement('header', 'rute-top');
  const title = createElement('h2', null, 'Bolleruten');
  title.tabIndex = -1;
  header.append(title);
  if (!model.stops.length) {
    header.append(
      createElement(
        'p',
        'sub',
        tieLastWord(
          'Gå en tur forbi flere boller. Tilføj steder fra deres kort, eller lad kortet finde en rute til dig.',
        ),
      ),
    );
    card.append(header, suggestionForm(model, handlers), ...notes(model));
    return card;
  }
  if (!model.plan) {
    header.append(createElement('p', 'sub', 'Finder vejen…'));
    card.append(header, ...notes(model));
    return card;
  }
  header.append(createElement('p', 'sub rute-sum', summaryText(model.plan)));
  header.append(
    createElement(
      'p',
      'sub',
      tieLastWord(
        `Hele turen ca. ${durationText(model.plan.minutes)}, med ${model.settings.stay} min ved hver bolle.`,
      ),
    ),
  );
  card.append(header, planList(model, handlers), ...notes(model), actionsBlock(model, handlers));
  if (model.canRetry) {
    const retry = createButton('ig del rute-igen', 'Prøv en anden rute');
    retry.addEventListener('click', handlers.suggestAgain);
    card.lastChild.querySelector('.rute-del').before(retry);
  }
  card.append(settingsBlock(model, handlers));
  return card;
};

export const renderRouteCompact = (model, handlers) => {
  const card = createElement('div', 'kort rute-kort');
  const title = createElement('h2', null, 'Bolleruten');
  title.tabIndex = -1;
  card.append(title);
  if (!model.plan) {
    card.append(createElement('p', 'sub', 'Finder vejen…'));
    return card;
  }
  card.append(createElement('p', 'sub rute-sum', summaryText(model.plan)));
  const list = createElement('ol', 'rute-mini');
  model.plan.visits.forEach((visit, i) => {
    const item = createElement(
      'li',
      visit.check.kind === 'lukket' || visit.check.kind === 'lukker' ? 'nej' : null,
    );
    const name = createButton('rute-sted');
    const number = createElement('span', 'rute-nr', String(i + 1));
    number.setAttribute('aria-hidden', 'true');
    name.append(number, createElement('b', null, visit.stop.place.navn));
    name.addEventListener('click', e => handlers.openPlace(visit.stop.index, e.detail === 0));
    item.append(name);
    list.append(item);
  });
  card.append(list, ...notes(model).slice(0, 1));
  const buttons = createElement('div', 'kort-knapper');
  if (model.links[0])
    buttons.append(createExternalLink('ig rute-afsted', 'Start ruten', model.links[0]));
  if (model.canFly) buttons.append(flyButton('ig alt del rute-flyv', handlers));
  const more = createButton('ig alt detaljer', 'Se planen');
  more.addEventListener('click', handlers.full);
  buttons.append(more);
  card.append(buttons);
  return card;
};
