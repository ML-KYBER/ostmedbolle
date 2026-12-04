import { h } from './dom.js';
import { number } from './format.js';

const REFUSED = {
  loft: 'Mere end 60 forsøg i timen blev afvist. Flere skrives ikke ned i denne time.',
  klon: 'Et login blev afvist, fordi adgangen lignede en kopi',
  invit: 'En invitation blev afvist',
  fortryd: 'Fortryd blev afvist, fordi noget nyere var ændret',
  signatur: 'En udgivelse blev afvist, fordi en underskrift ikke passede',
  pq: 'En udgivelse blev afvist, fordi ML-DSA-87 ikke kunne tjekkes',
  haandtag: 'Et login blev afvist, fordi adgangen ikke hører til medlemmet',
  ukendt: 'Et login blev afvist, fordi adgangen ikke er kendt',
  udfordring: 'Et login blev afvist, fordi det var for gammelt eller allerede brugt',
};

const visit = detail => detail.tabel === 'besoeg';
const bold = detail => h('b', detail.navn ?? '');
const target = (detail, place) => (visit(detail) ? ['en anmeldelse af ', place] : [place]);
const verb = text => (who, detail) => [`${who} ${text} `, ...target(detail, bold(detail))];

const LINES = {
  ind: who => [`${who} loggede ind med Face ID`],
  ud: who => [`${who} loggede ud`],
  trin: who => [`${who} bekræftede med Face ID`],
  opret: (who, detail) => [`${who} oprettede adgang${detail.enhed ? ` (${detail.enhed})` : ''}`],
  invit: (who, detail) => ['Invitation lavet til ', bold(detail)],
  fjern: (who, detail) =>
    detail.enhed
      ? [`En enhed (${detail.enhed}) blev fjernet fra `, bold(detail)]
      : [bold(detail), ' blev fjernet'],
  ret: (who, detail) =>
    detail.ny
      ? [`${who} ${visit(detail) ? 'skrev' : 'oprettede'} `, ...target(detail, bold(detail))]
      : [`${who} rettede `, ...target(detail, bold(detail))],
  skjul: verb('skjulte'),
  vis: verb('viste'),
  slet: verb('slettede'),
  gendan: verb('gendannede'),
  fortryd: (who, detail) => [`${who} fortrød en ændring af `, ...target(detail, bold(detail))],
  ryd: (who, detail) => [...target(detail, bold(detail)), ' røg ud af Papirkurv'],
  udgiv: (who, detail) => [
    `${who} udgav kortet`,
    detail.nr === undefined
      ? ''
      : ` (udgivelse ${detail.nr}${detail.antal === undefined ? '' : `, ${number(detail.antal)} steder`})`,
  ],
  import: (who, detail) => [
    `${number(detail.steder ?? 0)} steder og ${number(detail.besoeg ?? 0)} anmeldelser blev hentet ind`,
  ],
  noegle: (who, detail) => {
    if (detail.version !== undefined)
      return [`Nøglen til data blev skiftet til version ${detail.version}`];
    if (detail.navn || detail.enhed) {
      return [
        `${who} gav `,
        h('b', detail.navn ?? 'en enhed'),
        ` adgang${detail.enhed ? ` (${detail.enhed})` : ''}`,
      ];
    }
    return [`${who} lavede holdets nøgle`];
  },
  backup: (who, detail) => [
    detail.noegle
      ? 'Backupnøglen blev gemt'
      : `Backup forseglet${detail.stoerrelse ? ` (${number(Math.ceil(detail.stoerrelse / 1024))} kB)` : ''}`,
  ],
  afvist: (who, detail) => [REFUSED[detail.grund] ?? 'Et forsøg blev afvist'],
};

export function lineParts(line) {
  const detail = line.tekst !== null && typeof line.tekst === 'object' ? line.tekst : null;
  if (detail === null) return ['Linjen kan ikke læses'];
  const who = line.navn ?? (line.art === 'afvist' ? 'Nogen' : 'Systemet');
  return (LINES[line.art] ?? (() => ['En hændelse']))(who, detail);
}

export function chainCode(code) {
  return String(code).replace(/(.{4})(?=.)/g, '$1 ');
}
