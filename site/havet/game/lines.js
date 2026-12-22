export const NAMES = {
  kaptajn: 'Kaptajn Krumme',
  moeller: 'Møller Kerne',
  skorpe: 'Bagermester Skorpe',
  musse: 'Musse',
  smoermand: 'Smørmanden',
  krakost: 'Krakosten',
};

const steder = count => `${count} ${count === 1 ? 'sted' : 'steder'}`;
export const oste = count => `${count} ${count === 1 ? 'ost' : 'oste'}`;

export const QUAY = {
  hello: ['Nå, en gæst. Dem får vi ikke mange af, siden fyret gik ud.'],
  legend: ({ bolle, smor, ost, triple }) =>
    triple
      ? [
          `Hos ${triple} skete det: 6 for bollen, 6 for smørret og 6 for osten. På samme bolle.`,
          'Jeg har set den anden. Ude i tågen, før lyset gik.',
        ]
      : [
          `${steder(bolle)} har fået 6 for bollen, ${smor} for smørret og ${ost} for osten. Aldrig alle tre på samme bolle.`,
          'Men jeg har set den. Tre sekstaller. Ude i tågen, før lyset gik. Der er ingen, der tror på mig.',
        ],
  call: 'Herovre!',
  offer: 'Tag min jolle. Den er af brød, så prøv at holde den tør.',
  castOff: 'Kast los',
  lookAround: 'Se dig om',
  again: 'Klar til en tur mere?',
  afterStory: 'Du har set den. Jeg har set den. Så er vi to. Tag jollen, når du vil.',
  shut: 'Fyret først. Når skibene kan finde hjem, åbner jeg Bådhuset.',
  shopWithin: (name, bank) => `Du har ${oste(bank)}. Der ligger noget til dig i Bådhuset: ${name}.`,
  freight: place => `Skorpe har boller til ${place}. Han betaler i ost.`,
  freightLoad: 'Tag dem med',
  home: 'Velkommen hjem. Tør skoene af. Klar til en tur mere?',
  nightTip: 'Tryk på solen, så bliver det nat. Der er skibe, der kun sejler i mørke.',
  toNight: 'Gør det til nat',
  toDay: 'Gør det til dag',
  dailyCheese: 'Osteskibet var her i nat. Der hænger ny ost i gaden.',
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

export const TASK = {
  sael: count => `Stille nu: ${count} af 3 billeder`,
  vrag: count => `Vraget: ${count} af 3 er oppe`,
  storm: count => `Krakosten: ${count} af 3 tud`,
  seks: 'Tud, og følg svaret',
  fund: 'Dér står den',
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

export const MISSION_TITLES = {
  fyr: 'Tænd fyret',
  ost: 'Gennem hullerne',
  smoer: 'Smørløbet',
  hvede: 'Melet hjem',
  sael: 'Stille nu',
  vrag: 'Skatten på Rundstykket',
  storm: 'Krakosten',
  seks: 'Sekseren',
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

export const DONE = {
  fyr: [
    'Jeg kan se dig! Helt herindefra!',
    'Behold sydvesten. Du har fortjent at være tør. Fra nu af viser lyset dig vej.',
  ],
  ost: [
    '6 for osten. Den har ligget og ventet på nogen, der turde gå ind.',
    'Osteskibet sejler igen. Fra i morgen hænger der ny ost i gaden hver dag.',
  ],
  smoer: [
    '6 for smørret. Og det er stadig koldt.',
    'Smør resten under kølen. Så sejler den hurtigere.',
  ],
  hvede: [
    'Mel! Jeg har bagt af savsmuld i en uge. Ingen har sagt noget. Det er det værste.',
    'Her. 6 for bollen, fra min bedste dag. Kom forbi, så har jeg boller, der skal ud til øerne. Hver dag.',
  ],
  sael: ['Den ene blinkede. Den tager vi til november.', 'Resten hænger på tavlen.'],
  vrag: [
    'Det var mit skib. Jeg har ikke set den logbog siden den nat.',
    'Behold hjelmen. Jeg dykker ikke mere.',
  ],
  storm: [
    'Den ville bare have en bolle. Smeltet ost uden brød. Det gør noget ved én.',
    'Kasketten er min. Den tabte jeg herude i 1974. Behold den, du sejler bedre, end jeg gjorde.',
  ],
};

export const FLOUR = {
  meet: 'Seks sække til bageren i havnen. Færgen er gået på grund, så nu er det dig.',
  take: 'Læs dem om bord',
  later: 'Senere',
  how: 'Sejl op over bølgerne, ikke langs med dem. Og drej blødt.',
  lost: ['Sæk over bord!', 'Der gik en til.', 'Den kan svømme. Lidt.'],
  back: 'Den er våd, men den tæller.',
  few: 'Der er for få sække. Skorpe skal bruge mindst fire.',
  gone: 'Resten er blevet til dej. Hent seks nye.',
  big: 'Stor bølge! Vend stævnen mod den.',
  bigTag: 'Stor bølge',
  sack: 'Sæk',
  over: ['Flot. Lige op over.', 'Sådan!', 'Den så du komme.'],
};

export const SEALS = {
  start: 'Havnens kalender mangler en forside. Tag tre billeder af sælerne. Stille.',
  how: 'Sejl langsomt. Hold kikkerten på en sæl, til ringen er fuld.',
  loud: 'For hurtigt. Den hørte dig.',
  back: 'Den kom op igen.',
  shot: ['Den er god.', 'Den blinkede.', 'Fin profil.'],
  snap: 'Tag billedet',
};

export const WRECK = {
  start: 'S/S Rundstykket. Lasten ligger dernede endnu.',
  how: 'Mågens kan se den. Han skriger, når du er tæt på. Stop over den, og hold hornet nede for at hale.',
  cold: 'Koldt.',
  warm: 'Varmere.',
  hot: 'Lige her!',
  haul: 'Hold for at hale',
  tight: 'Slip lidt!',
  slipped: [
    'Den gled af krogen. Hal roligt.',
    'Giv den lidt line.',
    'Den er tung. Hold, slip, hold.',
  ],
  finds: [
    'En gummistøvle. Str. 43. Der bor nogen i den.',
    'En side af logbogen: "Så gik lyset ud. Der lugtede af pære."',
    'En kiste. 30 oste og en dykkerhjelm.',
  ],
};

export const KRAKEN = {
  start: 'Krakosten. Smeltet ost, seks arme, intet brød.',
  how: 'Hvor vandet bliver mørkt, kommer der en arm. Når den trækker vejret, så tud.',
  breath: 'Nu! Tud!',
  hits: ['Den blev forskrækket. To gange til.', 'Én gang til.', 'Vent. Den græder.'],
  hurt: ['Av. Det var smeltet.', 'Jollen er seje sager.', 'Uden om. Ikke igennem.'],
  give: 'Giv den en bolle',
  thanks: 'Tak.',
  ride: 'Krakosten bærer dig derhen',
};

export const FOG = {
  shut: ({ count }) =>
    count === 0
      ? 'Tågen lukker sig. Den vil se tre sekstaller.'
      : `Tågen lukker sig. Du har ${count} af 3 sekstaller.`,
  start: 'Nu kan jeg ikke se dig mere. Tud, og se, hvor tågen svarer.',
  answers: ['Der var noget.', 'Tættere på.', 'Jeg kan høre det herfra.', 'Der er den.'],
  far: 'Du er på vej ud igen. Tud en gang til.',
  signs: ['5,2', '5,6', '5,9'],
  land: 'Tag den',
  found: 'Den findes.',
  gone: 'Mågens!',
  captain: [
    'Så det er derfor, ingen nogensinde har fået en.',
    'Og så var det også ham med pæren.',
    'Men du så den. Nu er vi to. Tak.',
  ],
  berta: ({ navn, by, missing }) =>
    `Tættest på de tre sekstaller kom ${navn}, ${by}. Der manglede ${missing}.`,
  card: 'Jeg har set Sekseren',
};

export const CHEESE = {
  from: { havn: 'fra havet' },
  place: name => `Nyt sted: ${name}`,
  reward: cheese => `+${oste(cheese)}`,
};

export const SHOP = {
  title: 'Bådhuset',
  stall: 'Flydebutikken',
  bank: bank => `Din ost: ${bank}`,
  boat: 'Til båden',
  harbour: 'Til havnen',
  buy: price => `Køb for ${oste(price)}`,
  missing: count => `Du mangler ${oste(count)}`,
  wear: 'Sæt på',
  off: 'Tag af',
  mine: 'Din',
  on: 'På',
  stands: 'Står på kajen',
  next: (name, count) => `Næste ting: ${name}. Du mangler ${oste(count)}.`,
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
