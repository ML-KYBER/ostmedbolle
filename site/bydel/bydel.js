import { setupConsent } from '../assets/js/privacy/consent.js';
import { setupSiteMenu } from '../assets/js/pages/site-menu.js';
import { byId } from '../assets/js/core/elements.js';
import { collectDistricts } from './districts.js';
import { awardMedals, leaderText, pickVerdicts, summarise } from './standings.js';
import { createTable } from './table.js';
import { createCard } from './card.js';
import { createHeadToHead } from './head-to-head.js';

setupConsent();
setupSiteMenu();

const { steder } = await import('../assets/js/places/place-data.js');
const rows = awardMedals(collectDistricts(steder).map(summarise));
const verdicts = pickVerdicts(rows);
const openCard = createCard(byId('bydelskort'));

byId('lead').textContent = leaderText(rows);
createTable(byId('tavle'), byId('sortering'), rows, (row, source, fromKeyboard) =>
  openCard(row, verdicts.get(row.name), source, fromKeyboard),
);
createHeadToHead(byId('mod'), rows);
