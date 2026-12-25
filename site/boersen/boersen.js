import { steder } from '../kort/js/places/place-data.js';
import { setupConsent } from '../assets/js/privacy/consent.js';
import { setupSiteMenu } from '../assets/js/page/site-menu.js?v=2';
import { buildMarket } from './market.js';
import { cpi } from './cpi.js';
import { createBoard } from './board.js';
import { renderTicker } from './ticker.js';
import { renderSectors } from './sectors.js';
import { renderDeals, renderVisitorDeals } from './deals.js';
import { setupBell } from './bell.js';
import { showStatus } from './status.js';
import { fetchVisitorRatings } from './visitor-ratings.js';
import { setupHelp } from './help.js';

setupConsent();
setupSiteMenu();

const $ = id => document.getElementById(id);
const market = buildMarket(steder);

setupBell({ bell: $('klokke'), sound: $('lyd') });
showStatus($('status'));
renderTicker($('tape'), market.tickers, $('tape-styr'));
setupHelp($('hjaelp-knap'), $('hjaelp'));
const board = createBoard($('tavle'), market.tickers, market.sectors);
renderSectors($('sektorer'), market.sectors);
renderDeals($('handel'), market);
renderVisitorDeals($('folk-handel'), market.tickers, new Map());

const curves = $('kurver');
const hasBread = cpi.serier?.broed?.length > 0;
import('./charts.js')
  .then(module => module.renderCharts(curves, market, hasBread ? cpi : { ...cpi, hentet: null }))
  .catch(() => curves.remove());

const showRatings = async () => {
  const entries = await fetchVisitorRatings();
  board.setRatings(entries);
  renderVisitorDeals($('folk-handel'), market.tickers, entries);
};
requestAnimationFrame(() => setTimeout(showRatings, 0));
