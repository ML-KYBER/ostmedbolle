import { byId } from '../assets/js/core/elements.js';
import { date, decimal, kr, percentChange, whole } from './format.js';
import { foersteMaaned, hentet, senesteMaaned, tabel } from './data.js';

const COUNT_WORDS = [
  'Ingen steder',
  'Ét sted',
  'To steder',
  'Tre steder',
  'Fire steder',
  'Fem steder',
];

export const renderMethod = (facts, models) => {
  byId('metode-data').textContent =
    `Kun steder i Danmark med en kendt pris: ${facts.n} besøg. ${facts.missing} besøg mangler en pris. ${COUNT_WORDS[facts.repeated] ?? `${facts.repeated} steder`} har priser fra mere end ét besøg.`;
  byId('metode-ens').textContent =
    `Intervallet er omtrentligt, fordi mange priser er ens: ${facts.tiesAtTypical} boller kostede præcis ${kr(facts.typical)}`;
  const latest = models.index.periods.find(p => p.years.join() === facts.latest.years.join());
  const range = ({ lower, upper }) =>
    `${whole(percentChange(lower))} til ${whole(percentChange(upper))}\u00a0%`;
  const hc3 = byId('metode-hc3');
  hc3.textContent =
    latest.bootstrap && latest.hc3
      ? `For ${facts.latest.years.at(-1)} giver den ${range(latest.hc3)}, bootstrap giver ${range(latest.bootstrap)}.`
      : '';
  byId('kilde-tal').textContent =
    `Tabel ${tabel}, månedstal fra ${date(foersteMaaned)} til ${date(senesteMaaned)}, hentet ${date(hentet)}.`;
  const { ratio, bootstrap, hc3: scoreHc3 } = models.index.score;
  byId('metode-score').textContent =
    `Ét BMO-point mere følger i modellen med en prisforskel på ${decimal(percentChange(ratio))}\u00a0%, med 95\u00a0% sikkerhed mellem ${decimal(percentChange((bootstrap ?? scoreHc3).lower))} og ${decimal(percentChange((bootstrap ?? scoreHc3).upper))}\u00a0%.`;
};
