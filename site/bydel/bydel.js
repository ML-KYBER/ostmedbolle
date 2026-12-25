import { steder } from '../kort/js/places/place-data.js';
import { setupConsent } from '../assets/js/privacy/consent.js';
import { setupSiteMenu } from '../assets/js/page/site-menu.js?v=2';
import { collectDistricts } from './districts.js';
import { awardMedals, leaderText, pickVerdicts, summarise } from './standings.js';
import { createTable } from './table.js';
import { createCard } from './card.js';
import { createHeadToHead } from './head-to-head.js';

setupConsent();
setupSiteMenu();

const $ = id => document.getElementById(id);
const rows = awardMedals(collectDistricts(steder).map(summarise));
const verdicts = pickVerdicts(rows);
const openCard = createCard($('bydelskort'));

$('lead').textContent = leaderText(rows);
createTable($('tavle'), $('sortering'), rows, (row, source, fromKeyboard) =>
  openCard(row, verdicts.get(row.name), source, fromKeyboard),
);
createHeadToHead($('mod'), rows);
