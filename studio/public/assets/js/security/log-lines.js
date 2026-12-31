import { h } from '../core/dom.js';
import { number } from '../core/format.js';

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

const owner = name => (/[sxz]$/i.test(name) ? `${name}'` : `${name}s`);
const print = code => h('span.aftryk', chainCode(code));
const visit = detail => detail.tabel === 'besoeg';
const bold = detail => h('b', detail.navn ?? '');
const target = (detail, place) => (visit(detail) ? ['en anmeldelse af ', place] : [place]);
const verb = text => (who, detail) => [`${who} ${text} `, ...target(detail, bold(detail))];

function returnedKey(detail, name) {
  const gave = ' gav en nøgle tilbage, som ikke var holdets';
  return name
    ? [h('b', owner(name)), ` ${detail.enhed ?? 'enhed'}${gave}`]
    : [`En enhed${detail.enhed ? ` (${detail.enhed})` : ''}${gave}`];
}

function statsKey(who, detail) {
  const done = detail.statistik === 'skiftet' ? 'skiftede' : 'satte';
  const dropped = detail.slettet ? ` og slettede ${number(detail.slettet)} låste timer` : '';
  return [
    `${who} ${done} statistikkens nøgle${dropped}, fingeraftryk `,
    print(detail.aftryk ?? ''),
  ];
}

function givenAccess(who, detail) {
  return [
    `${who} gav `,
    h('b', detail.navn ?? 'en enhed'),
    ` adgang${detail.enhed ? ` (${detail.enhed})` : ''}`,
  ];
}

const CONFIRMED = {
  'laas-op': 'låste op med Face ID',
  ret: 'bekræftede en rettelse med Face ID',
  adgang: 'bekræftede med Face ID, at en enhed får adgang',
  skift: 'bekræftede med Face ID, at holdets nøgle skiftes',
  udgiv: 'bekræftede med Face ID, at kortet udgives',
  statistik: 'bekræftede med Face ID, at nøglen til statistikken skiftes',
};

function teamKey(who, detail) {
  if (detail.hold === undefined) return ['En nøgle blev ændret'];
  if (detail.foer !== undefined)
    return [`${who} skiftede holdets nøgle til version ${detail.hold}`];
  if (!detail.omlagt) return [`${who} lavede holdets nøgle`];
  const lost = detail.tabt > 0 ? `, men ${number(detail.tabt)} kunne ikke åbnes` : '';
  return [`Kladder, noter og statistik blev låst om til holdets nye nøgle${lost}`];
}

const LINES = {
  ind: who => [`${who} loggede ind med Face ID`],
  ud: who => [`${who} loggede ud`],
  trin: (who, detail) => [`${who} ${CONFIRMED[detail.handling] ?? 'bekræftede med Face ID'}`],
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
  noegle: (who, detail, line) => {
    if (detail.udgaaet !== undefined)
      return [`Den udgåede nøgle i version ${detail.udgaaet} blev slettet for altid`];
    if (detail.version !== undefined)
      return [`Nøglen til data blev skiftet til version ${detail.version}`];
    if (detail.retur) return returnedKey(detail, detail.navn ?? line.navn);
    if (detail.statistik) return statsKey(who, detail);
    if (detail.aftryk) return [`${who} fik en ny enhedsnøgle, fingeraftryk `, print(detail.aftryk)];
    if (detail.navn || detail.enhed) return givenAccess(who, detail);
    return teamKey(who, detail);
  },
  backup: (who, detail) => [
    detail.noegle
      ? 'Backupnøglen blev gemt'
      : `Backup forseglet${detail.stoerrelse ? ` (${number(Math.ceil(detail.stoerrelse / 1024))} kB)` : ''}`,
  ],
  afvist: (who, detail, line) =>
    detail.grund === 'loft' && line.navn
      ? ['For mange afvisninger for ', h('b', line.navn), ' i denne time, resten skrives ikke']
      : [REFUSED[detail.grund] ?? 'Et forsøg blev afvist'],
};

export function lineParts(line) {
  const detail = line.tekst !== null && typeof line.tekst === 'object' ? line.tekst : null;
  if (detail === null) return ['Linjen kan ikke læses'];
  const who = line.navn ?? (line.art === 'afvist' ? 'Nogen' : 'Systemet');
  return (LINES[line.art] ?? (() => ['En hændelse']))(who, detail, line);
}

export function chainCode(code) {
  return String(code).replace(/(.{4})(?=.)/g, '$1 ');
}
