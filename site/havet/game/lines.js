import { cheeses } from '../../assets/js/cheese/words.js';

export * from './mission-lines.js';

export const NAMES = {
  kaptajn: 'Kaptajn Krumme',
  moeller: 'Møller Kerne',
  skorpe: 'Bagermester Skorpe',
  smoermand: 'Smørmanden',
  krakost: 'Krakosten',
};

const lastTwoTogether = text => text.replace(/ (?=\S+$)/, '\u00a0');

const steder = count => `${count} ${count === 1 ? 'sted' : 'steder'}`;

export const QUAY = {
  hello:
    'Nå, en gæst. Jeg er Krumme, kaptajn her i havnen. Her er stille, for fyret er gået ud, og så kan skibene ikke finde\u00a0hjem.',
  whatHappened: 'Hvad skete der?',
  legend: ({ bolle, smor, ost, triple }) =>
    triple
      ? `Hos ${triple} skete det: 6 for bollen, 6 for smørret og 6 for osten, på samme bolle. Der er en til, og den hedder Sekseren. Jeg så den ude i tågen, lige før lyset\u00a0gik.`
      : `${steder(bolle)} har fået 6 for bollen, ${smor} for smørret og ${ost} for osten. Aldrig alle tre på samme bolle. Men den findes, og den hedder Sekseren. Jeg så den ude i tågen, lige før lyset\u00a0gik.`,
  legendWithoutNumbers:
    'Mange steder har fået 6 for bollen, for smørret eller for osten. Alle tre på samme bolle er næsten ikke til at finde. Men den findes, og den hedder Sekseren. Jeg så den ude i tågen, lige før lyset\u00a0gik.',
  whatNow: 'Hvad gør vi?',
  call: 'Herovre!',
  offer:
    'Tag min jolle, og få lys i fyret. Så leder vi efter Sekseren bagefter. Tryk på Kast los, så sejler du. Tryk på Se dig om, så bliver du på\u00a0kajen.',
  castOff: 'Kast los',
  lookAround: 'Se dig om',
  again: 'Klar til en tur mere?',
  afterStory: 'Du har set den. Jeg har set den. Så er vi to. Tag jollen, når du\u00a0vil.',
  shut: 'Fyret først. Når skibene kan finde hjem, åbner jeg\u00a0Bådhuset.',
  shopWithin: (name, bank) =>
    lastTwoTogether(`Du har ${cheeses(bank)}. Der ligger noget til dig i Bådhuset: ${name}.`),
  freight: place => `Skorpe har boller til ${place}. Han betaler i\u00a0ost.`,
  freightLoad: 'Tag dem med',
  home: 'Velkommen hjem. Tør skoene af. Klar til en tur\u00a0mere?',
  nightTip: 'Tryk på solen, så bliver det nat. Der er skibe, der kun sejler i\u00a0mørke.',
  toNight: 'Gør det til nat',
  toDay: 'Gør det til dag',
  dailyCheese: 'Osteskibet var her i nat. Der hænger ny ost i\u00a0gaden.',
  news: {
    shop: 'Du har råd til noget',
    freight: 'Der er fragt til dig',
    cheese: 'Der er ny ost i gaden',
    night: 'Jeg har et tip',
    home: 'Velkommen hjem!',
  },
  back: 'Forrige sted',
  onwards: 'Næste sted',
  stops: {
    by: 'Til Bollebyen',
    tavle: 'Opslagstavlen',
    kaptajn: 'Kaptajn Krumme',
    baadhus: 'Bådhuset',
    jolle: 'Kast los',
  },
};

export const FILM = {
  chart: 'Tre øer. Et sekstal på hver.',
  shadow: 'Den behøver vi ikke tale om.',
  go: 'God vind!',
  title: 'Bollehavet',
  skip: 'Spring over',
};

export const STEER = {
  touch: 'Træk med fingeren, så sejler den. Slip, og den glider.',
  mouse: 'Piletasterne styrer. Op er frem. Du kan også trække med musen.',
  horn: 'Der er et horn. Det hjælper på næsten alt.',
  look: 'Ser du et dyr, så hold kikkerten på det et øjeblik.',
  chart: 'Tryk på et sted på kortet, så sejler jollen selv.',
};

export const RADIO = {
  first: 'Prøve, prøve. Kan du høre mig? Det er en dåse med en snor i.',
  toFyr: 'Fyret ligger forude. Du kan ikke tage fejl. Det er det, der ikke lyser.',
  edge: 'Snoren er ikke længere. Vend om.',
  edgeSign: 'Her er kortet slut',
  bump: ['Det var land.', 'Jollen er af brød. Ikke af gummi.', 'Vi kalder det en ankomst.'],
  knock: ['Det var ikke land.', 'Den kom fra styrbord. Tror jeg.', 'Vink pænt, og sejl videre.'],
  bottle: 'Der ligger en flaske. Folk skriver til hinanden om boller.',
  wheel: 'En hel ost! Den må være faldet af et skib.',
  sixOne: 'Et sekstal i masten. Det klæder dig.',
  sixTwo: 'To! Nu begynder jeg at tro på det igen.',
  sixThree: 'Tre sekstaller. Så er der kun tågen tilbage.',
  butter: 'Med smør under kølen sejler den hurtigere. Og den holder tæt.',
  ships: 'Se! Skibene sejler igen.',
  duck: 'En badeand. Den har været undervejs siden 1992.',
  unknown: 'Den ø står ikke på kortet. Nu gør den.',
  stall: 'Flydebutikken! Den er aldrig samme sted to gange.',
  krakenFriend: 'Den kippede med en arm. Jeg tror, den hilste.',
};

export const STUCK = {
  gull: 'Mågens siger, det er den vej.',
  gullAgain: 'Han siger det igen. Lidt højere.',
  offer: 'Skal jeg vise vej?',
  yes: 'Vis vej',
  no: 'Jeg kigger bare',
  quiet: 'Helt i orden. Råb, hvis du bliver væk.',
  ashore: 'Du sidder fast. Jeg skubber dig fri.',
  gentler: 'Prøv igen. Jeg har bedt havet om at tage det roligt.',
  skipOffer: 'Skal jeg tage den for dig? Det bliver mellem os.',
  skipYes: 'Krumme klarer den',
  skipNo: 'Et forsøg til',
  skipDone: 'Sådan. Vi siger, det var dig.',
};

export const WHAT_NOW = {
  title: 'Hvad nu?',
  course: 'Sæt kurs',
  steer: 'Sådan styrer du',
  calmOn: 'Roligt hav: til',
  calmOff: 'Roligt hav: fra',
  nightOn: 'Nat: til',
  nightOff: 'Nat: fra',
  close: 'Sejl videre',
};

export const GOALS = {
  fyr: { short: 'Sejl til Fyret', how: 'Fyret er gået ud. Sejl hen til broen, og gå i land.' },
  ost: {
    far: 'Noget gult mod øst',
    short: 'Ostøen: Gennem hullerne',
    how: 'Det ene sekstal ligger midt inde i osten. Gå i land, og find ind til midten.',
  },
  smoer: {
    far: 'Noget blankt mod vest',
    short: 'Smørholm: Smørløbet',
    how: 'Det sidste kolde smør skal ned til vandet, før solen får det. Gå i land på Smørholm.',
  },
  hvede: {
    far: 'Noget, der drejer mod nordøst',
    short: 'Hveden: Melet hjem',
    how: 'Mølleren har seks sække til bageren i havnen. Læg til ved Hveden, og sejl dem hjem.',
  },
  seks: {
    short: 'Ind i tågen',
    how: 'Du har tre sekstaller i masten. Sejl ind i tågen mod nord, og tud i hornet.',
  },
  vrag: {
    far: 'En mast, der ikke rører sig',
    short: 'Vraget: Lasten på bunden',
    how: 'Lasten ligger rundt om vraget. Mågens skriger mere, jo tættere du er på.',
  },
  sael: {
    far: 'Noget, der kigger på dig',
    short: 'Sælbanken: Stille nu',
    how: 'Sejl langsomt ind til sælerne, og hold kikkerten på hver af dem.',
  },
  storm: {
    far: 'Regn, men kun ét sted',
    short: 'Stormhjørnet: Krakosten',
    how: 'Sejl uden om armene. Tud i hornet, når den trækker vejret.',
  },
  freight: { short: place => `Boller til ${place}`, how: 'Aflevér Skorpes boller ved broen.' },
  flour: {
    short: aboard => `Melet hjem: ${aboard} af 6`,
    how: 'Sejl op over bølgerne, og drej blødt.',
  },
  course: { short: place => `Kurs mod ${place}` },
  free: {
    short: 'Havet er dit',
    how: 'Der er dyr, flasker og et par ting, vi ikke har sat på kortet.',
  },
};

export const PLACE_TEXT = {
  havn: { sub: 'Her er altid kaffe', teaser: '' },
  fyr: { sub: 'Går aldrig ud. Næsten.', teaser: '' },
  ost: { sub: 'Herfra kommer al ost i Bollebyen', teaser: 'Noget gult. Det lugter.' },
  smoer: { sub: 'Mindre hver sommer', teaser: 'Blankt. Og glat.' },
  sael: { sub: 'Tal sagte', teaser: 'Det kigger på dig.' },
  hvede: { sub: 'Vind, korn og en mølle, der klager', teaser: 'Noget drejer rundt.' },
  vrag: { sub: 'S/S Rundstykket, gået på grund', teaser: 'En mast, der ikke rører sig.' },
  storm: { sub: 'Det regner kun her', teaser: 'Hold dig væk.' },
  seks: { sub: 'Ingen ved, hvor stor den er', teaser: 'Her kan man intet se.' },
  ukendt: { sub: 'Den står ikke på kortet. Nu gør den.', teaser: '' },
};

export const LAND = {
  go: 'Gå i land',
  dock: 'Læg til',
  into: {
    ost: 'på Ostøen',
    smoer: 'på Smørholm',
    fyr: 'på Fyret',
    hvede: 'ved Hveden',
    havn: 'i havnen',
  },
  again: 'En gang til',
  onwards: 'Sejl videre',
  well: 'Flot klaret',
  steer: 'Styr selv',
  deliver: 'Aflevér bollerne',
  goods: 'Se varerne',
  delivered: 'De er varme endnu. Tak!',
  locked: 'Døren binder derinde. Prøv igen om lidt.',
};

export const CHEESE = {
  from: { havn: 'fra havet' },
  place: name => `Nyt sted: ${name}`,
  reward: cheese => `+${cheeses(cheese)}`,
};

export const SHOP = {
  title: 'Bådhuset',
  stall: 'Flydebutikken',
  bank: bank => `Din ost: ${bank}`,
  boat: 'Til båden',
  harbour: 'Til havnen',
  buy: price => `Køb for ${cheeses(price)}`,
  missing: count => `Du mangler ${cheeses(count)}`,
  wear: 'Sæt på',
  off: 'Tag af',
  mine: 'Din',
  on: 'På',
  stands: 'Står på kajen',
  next: (name, count) => `Næste ting: ${name}. Du mangler ${cheeses(count)}.`,
  enough: name => `Næste ting: ${name}. Du har ost nok.`,
  all: 'Du har købt hele butikken.',
  where: 'Ost driver rundt på havet. Resten finder du i gaden og i Bolleflugten.',
  goods: {
    'vimpel-stribet': ['Stribet vimpel', 'Ser hurtig ud. Er det ikke.'],
    'sejl-rugbroed': ['Rugbrødssejl', 'Tungt, men det mætter.'],
    'sejl-stribet': ['Stribet sejl', 'Som en badedragt.'],
    'sejl-dannebrog': ['Dannebrogssejl', 'Faldt ned fra himlen. Igen.'],
    'sejl-stjerner': ['Stjernesejl', 'Lyser om natten.'],
    'figur-and': ['And i stævnen', 'Holder øje. Blinker aldrig.'],
    'figur-croissant': ['Croissant i stævnen', 'Fransk. Klager over bølgerne.'],
    net: ['Ketsjer', 'Fanger den ost, du næsten ramte.'],
    lanterne: ['Stærk lanterne', 'Rækker længere om natten og i tågen.'],
    horn: ['Dybt horn', 'Dyrene kan høre det langt væk.'],
    'skrog-rugbroed': ['Rugbrødskutteren', 'Tung i svinget. Tager bølgerne roligt.'],
    'skrog-croissant': ['Croissanten', 'Let, hurtig og lidt fedtet.'],
    lygter: ['Lygter på kajen', 'Så kan man se, hvor man falder i.'],
    baenk: ['Bænk med udsigt', 'Med termokande.'],
    flag: ['Flag over havnen', 'Der er altid nogen, der har fødselsdag.'],
    ostebod: ['Ostebod', 'Ost på pind. Uden pind, hvis man spørger.'],
    statue: ['Statue af Mågens', 'Han bad selv om den.'],
  },
};

export const BOARD = {
  title: 'Opslagstavlen',
  missions: 'Opgaver',
  open: 'Venter',
  done: 'Klaret',
  well: 'Flot klaret',
  sixes: 'Sekstaller',
  book: 'Logbogen',
  places: 'Steder',
  photo: 'Sæler, taget fra en jolle',
  today: 'I dag',
  bottles: (taken, all) => `Flasker: ${taken} af ${all}`,
  freightNone: 'Dagens fragt: spørg kaptajnen',
  freightOn: place => `Dagens fragt: på vej til ${place}`,
  freightDone: 'Dagens fragt: leveret',
};

export const BOOK = {
  title: 'Logbogen',
  count: (seen, all) => `${seen} af ${all} dyr`,
  unseen: 'Ikke set endnu',
  full: 'Alle dyr er set. Krumme har købt en ny bog.',
  new: name => `${name} er i Logbogen`,
  seen: 'Set',
  back: 'Forrige side',
  next: 'Næste side',
};

export const CHART = {
  title: 'Søkortet',
  you: 'Du er her',
  goTo: name => `Sæt kurs mod ${name}`,
  goToUnknown: 'Sejl derhen',
  carried: 'Rejs med Krakosten',
  end: 'Her er kortet slut',
  home: 'Hjem til havnen',
  unknown: 'Ikke fundet',
};

export const BOTTLE = {
  title: 'Flaskepost',
  text: ({ navn, by, dato }) => `${navn}, ${by}. Besøgt ${dato}.`,
  grades: { bolle: 'Bolle', smor: 'Smør', ost: 'Ost' },
  link: 'Se stedet på Bollekortet',
  close: 'Sæt proppen i',
};

export const CARD = {
  title: 'Et postkort fra Bollehavet',
  share: 'Del',
  save: 'Gem billedet',
  copied: 'Linket er kopieret.',
  shared: 'Delt.',
  failed: 'Det gik ikke.',
};

export const PAGE = {
  back: 'Til Bollebyen',
  town: 'Bollebyen',
  quay: 'Bollehavnen',
  close: 'Luk',
  toQuay: 'Til havnen',
  sound: 'Slå lyden til',
  mute: 'Slå lyden fra',
  chart: 'Søkort',
  horn: 'Tud i hornet',
  look: 'Kikkert',
  goal: 'Hvad nu?',
  loading: 'Pumper vand i havet',
  lost: 'Havet gik ud. Genindlæs siden.',
  reload: 'Genindlæs',
  noDepth: 'Din browser kan ikke tegne havet. Du kan stadig gå på kajen og tage i land fra kortet.',
  seaOnly: 'Den opgave kræver, at havet kan tegnes. Krumme fortæller den gerne.',
  tellMe: 'Fortæl',
};
