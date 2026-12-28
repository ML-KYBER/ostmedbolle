import { setupConsent } from '../assets/js/privacy/consent.js';
import { setupSiteMenu } from '../assets/js/pages/site-menu.js';
import { byId } from '../assets/js/core/elements.js';
import { buildMarket } from './market.js';
import { cpi } from './cpi.js';
import { createBoard } from './board.js';
import { renderTicker } from './ticker.js';
import { renderSectors } from './sectors.js';
import { renderDeals, renderVisitorDeals } from './deals.js';
import { setupBell } from './bell.js';
import { fetchVisitorRatings } from './visitor-ratings.js';
import { setupHelp } from './help.js';

setupConsent();
setupSiteMenu();
setupBell({ bell: byId('klokke'), sound: byId('lyd') });
setupHelp(byId('hjaelp-knap'), byId('hjaelp'));

const [{ steder }, { showStatus }] = await Promise.all([
  import('../assets/js/places/place-data.js'),
  import('./status.js'),
]);
const market = buildMarket(steder);

showStatus(byId('status'));
renderTicker(byId('tape'), market.tickers, byId('tape-styr'));
const board = createBoard(byId('tavle'), market.tickers, market.sectors);
renderSectors(byId('sektorer'), market.sectors);
renderDeals(byId('handel'), market);
renderVisitorDeals(byId('folk-handel'), market.tickers, new Map());

const curves = byId('kurver');
const hasBread = cpi.serier?.broed?.length > 0;
import('./charts.js')
  .then(module => module.renderCharts(curves, market, hasBread ? cpi : { ...cpi, hentet: null }))
  .catch(() => curves.remove());

const showRatings = async () => {
  const entries = await fetchVisitorRatings();
  board.setRatings(entries);
  renderVisitorDeals(byId('folk-handel'), market.tickers, entries);
};

requestAnimationFrame(() => setTimeout(showRatings, 0));
