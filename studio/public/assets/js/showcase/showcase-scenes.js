import { detailsScene, gradesScene, placeScene, publishScene } from './showcase-review.js';
import { homeScene, instagramScene, placesScene } from './showcase-screens.js';
import { statsScene } from './showcase-stats.js';
import {
  exportScene,
  homeScreenScene,
  newsletterScene,
  securityScene,
  trashScene,
} from './showcase-more.js';

const appKind = isWide => (isWide ? 'pc' : 'tlf');

export const SCENES = [
  {
    title: 'Hjem',
    glyph: 'hjem',
    kind: appKind,
    build: homeScene,
    text: 'Tallene, kladderne og det nyeste i logbogen samlet ét sted. Her ses også, om noget venter på at komme på kortet.',
  },
  {
    title: 'Vælg stedet',
    group: 'Ny anmeldelse',
    glyph: 'plus',
    kind: () => 'tlf',
    build: placeScene,
    text: 'En anmeldelse starter med stedet. Søg blandt de kendte steder, eller tilføj et nyt.',
  },
  {
    title: 'Giv karakterer',
    group: 'Ny anmeldelse',
    glyph: 'folk',
    kind: () => 'tlf',
    build: gradesScene,
    text: 'Bollen, osten, smørret, kaffen og det søde får op til seks boller hver. Scoren regner sig selv ud efter holdets egen regel.',
  },
  {
    title: 'Detaljer',
    group: 'Ny anmeldelse',
    glyph: 'kopi',
    kind: () => 'tlf',
    build: detailsScene,
    text: 'Dato, ost, pris og link til opslaget. Den private note kan kun holdet læse, og den kommer aldrig på kortet.',
  },
  {
    title: 'Udgiv med Face ID',
    group: 'Ny anmeldelse',
    glyph: 'face',
    kind: isWide => (isWide ? 'par' : 'tlf'),
    build: publishScene,
    text: 'Kortet vises, præcis som det kommer til at se ud. Et tryk og Face ID, så er anmeldelsen ude.',
  },
  {
    title: 'Steder',
    glyph: 'sted',
    kind: appKind,
    build: placesScene,
    text: 'Alle steder i én liste med filtre for bydel og manglende åbningstider. Navn, tider og bollen på kortet rettes samme sted.',
  },
  {
    title: 'Instagram-kort',
    glyph: 'foto',
    kind: () => 'story',
    build: instagramScene,
    text: 'Kort til opslag og story bliver lavet ud fra anmeldelsen. Læg et foto bag, kopiér teksten og hent billedet.',
  },
  {
    title: 'Statistik',
    glyph: 'graf',
    kind: appKind,
    build: statsScene,
    text: 'Besøg lige nu og dag for dag, og hvor folk kommer fra. Uden cookies, og kun holdet kan læse tallene.',
  },
  {
    title: 'Nyhedsbrev',
    glyph: 'brev',
    kind: () => 'tlf',
    build: newsletterScene,
    text: 'Dem, der har skrevet sig op, med navn og tidspunkt. Listen bruges kun til\u00a0nyhedsbrevet.',
  },
  {
    title: 'Sikkerhed og logbog',
    glyph: 'skjold',
    kind: appKind,
    build: securityScene,
    text: 'Hvert lag bliver tjekket, mens man kigger. Logbogen skriver alt ned, og ingen linje kan rettes bagefter.',
  },
  {
    title: 'Papirkurv',
    glyph: 'skrald',
    kind: () => 'tlf',
    build: trashScene,
    text: 'Alt kan fortrydes i ti sekunder. Det, der slettes, ligger i papirkurven i 30 dage.',
  },
  {
    title: 'Eksport',
    glyph: 'eksport',
    kind: appKind,
    build: exportScene,
    text: 'Alle anmeldelser som regneark til Excel eller Numbers, og den underskrevne fil, som kortet bygger på.',
  },
  {
    title: 'Hjemmeskærm og nat',
    glyph: 'maane',
    kind: () => 'par',
    build: () =>
      homeScreenScene(document.documentElement.classList.contains('dark') ? 'fv-dag' : 'dark'),
    text: 'Studio ligger på hjemmeskærmen som en app og kan skifte til nattens farver.',
  },
];
