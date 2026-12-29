import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();
const SITE = path.join(ROOT, 'site');

/** Where the privacy text says that the browser keeps the key. A new key needs a line here and there. */
const TOLD = {
  'bmo-mode': 'mørk tilstand',
  'bmo-lyd': 'om lyden er slået til',
  'bmo-boersen-lyd': 'klokken på Bollebørsen',
  'bmo-*-rekord': 'dine rekorder',
  'bmo-flugt-rekord': 'dine rekorder',
  'bmo-*-seneste': 'de seneste 20 resultater i hvert spil',
  'bmo-navn': 'dine navne på highscorelisten',
  'bmo-navne': 'dine navne på highscorelisten',
  'bmo-navnekode': 'med deres navnekode',
  'bmo-bedom': 'dine bedømmelser',
  'bmo-enhed': 'med deres kode',
  'bmo-stem': 'din stemme i Folkets næste bolle',
  'bmo-stem-fest': 'konfetti for din stemme',
  'bmo-spoerg': 'dine seneste fem spørgsmål til Spørg bollen',
  'bmo-gaet': 'dine resultater i Gæt bollen',
  'bmo-bolletype': 'din bolletype fra quizzen',
  'bmo-horoskop-tegn': 'dit valgte tegn i Bollehoroskopet',
  'bmo-bag': 'din seneste bolle fra Bollesimulatoren',
  'bmo-taarn-rekord': 'din bedste tid i Bolletårnet',
  'bmo-besoeg': 'hvor mange gange du har været forbi',
  'bmo-rum': 'hvor mange gange du er landet på forsiden',
  'bmo-by': 'budt velkommen i byen',
  'bmo-herold': 'og på borgen',
  'bmo-gade': 'hvilke steder du har besøgt',
  'bmo-gade-x': 'hvor på gaden du stod sidst',
  'bmo-by-ost': 'hvilke osteskiver du har spist',
  'bmo-by-ost-dag': 'hvilken dag der sidst kom ny ost på gaden',
  'bmo-by-vink': 'hvilke tip du har set',
  'bmo-by-fest': 'om du allerede har fået fejringen',
  'bmo-holger': 'hvilket tip Holger er nået til',
  'bmo-holger-hej': 'om du har hilst på Holger',
  'bmo-lulu': 'Lulu',
  'bmo-vogter': 'Vogteren',
  'bmo-ostebank': 'hvor meget ost du har',
  'bmo-hatte': 'hvilke hatte du har købt i Kiosken',
  'bmo-hat': 'hvilken du har på',
  'bmo-hatte-hav': 'dine hatte',
  'bmo-hav': 'På Bollehavet huskes',
  'bmo-dor': 'så overgangen kan spille',
  'bmo-hus-ud': 'så overgangen kan spille',
  'bmo-hjem': 'så overgangen kan spille',
  'bmo-historie': 'så overgangen kan spille',
  'bmo-til-havet': 'Bollehavet og Studio',
  'bmo-fra-havet': 'Bollehavet og Studio',
  'ost-ud': 'så overgangen kan spille',
  'bmo-nyhed-tur': 'hvornår dit besøg begyndte',
  'bmo-nyhed-vist': 'om du har set tilmeldingen',
  'bmo-nyhed': 'om du har skrevet dig op',
  'bmo-nyhed-nej': 'Vis ikke igen',
  'bmo-rute': 'hvilke steder du har lagt på Bolleruten',
  'bmo-flyv-tempo': 'hvor hurtigt du flyver den',
  'bmo-kort-lag': 'om du har slået Flere bagerier fra',
  'bmo-samtykke': 'Dit svar på, om vi må tælle med',
  'bmo-samtykke-vist': 'at du er blevet spurgt',
};
// A class name, a key that is only cleared away, and a trial that is deleted at once.
const NOT_KEPT = ['bmo-logo', 'bmo-genveje', 'bmo-samtykke-proeve'];

const KEY = /['"`](bmo-(?:[a-z-]|\$\{[^}]+\})+)['"`]|[sg]etItem\(['"]([^'"]+)['"]/g;
const keys = new Set();
for (const file of globSync('**/*.{js,html}', { cwd: SITE })) {
  if (/(^|\/)(lib|three|pitch)\//.test(file)) continue;
  for (const [, named, stored] of readFileSync(path.join(SITE, file), 'utf8').matchAll(KEY))
    keys.add((named ?? stored).replace(/\$\{[^}]+\}/g, '*'));
}

const list = readFileSync(path.join(SITE, 'index.html'), 'utf8').match(
  /<p>(Siden bruger ikke cookies\..*)<\/p>/,
)[1];
for (const key of [...keys].filter(name => !NOT_KEPT.includes(name)).sort())
  check(`the privacy text tells about ${key}`, list.includes(TOLD[key]), TOLD[key] ?? 'no line');
for (const key of Object.keys(TOLD)) check(`${key} is still in use`, keys.has(key));

finish();
