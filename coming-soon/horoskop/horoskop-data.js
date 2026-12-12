export const SIGNS = [
  { id: 'rundstykket', name: 'Rundstykket', type: 'purist', motto: 'Rent, sprødt og uden omsvøb.' },
  {
    id: 'kaiserbollen',
    name: 'Kaiserbollen',
    type: 'purist',
    motto: 'Fem snit og stor selvtillid.',
  },
  { id: 'briochen', name: 'Briochen', type: 'smor', motto: 'Blød, gylden og lidt for flot.' },
  {
    id: 'smoerbollen',
    name: 'Smørbollen',
    type: 'smor',
    motto: 'Hellere et lag for meget end et for lidt.',
  },
  { id: 'havartien', name: 'Havartien', type: 'ost', motto: 'Mild udenpå, smeltet indeni.' },
  {
    id: 'vesterhavsosten',
    name: 'Vesterhavsosten',
    type: 'ost',
    motto: 'Kommer sent, men bliver længe.',
  },
  { id: 'kardemommebollen', name: 'Kardemommebollen', type: 'kit', motto: 'Duften går foran dig.' },
  { id: 'hveden', name: 'Hveden', type: 'kit', motto: 'En kop kaffe gør alt bedre.' },
  { id: 'skolebollen', name: 'Skolebollen', type: 'spar', motto: 'Lidt skal der til.' },
  {
    id: 'fiberbollen',
    name: 'Fiberbollen',
    type: 'spar',
    motto: 'Mæt, tilfreds og med penge tilbage.',
  },
  {
    id: 'tebirkesen',
    name: 'Tebirkesen',
    type: 'balance',
    motto: 'Fryser ikke, drysser en smule.',
  },
  {
    id: 'cheddarbollen',
    name: 'Cheddarbollen',
    type: 'balance',
    motto: 'Alt i balance, ost i midten.',
  },
];

export const TYPE_TO_SIGN = {
  purist: 'rundstykket',
  smor: 'briochen',
  ost: 'havartien',
  kit: 'kardemommebollen',
  spar: 'skolebollen',
  balance: 'tebirkesen',
};

export const MOODS = [
  'Dagen kræver tålmodighed og en varm bolle.',
  'Noget godt venter dig bag næste hjørne.',
  'Gør i dag lidt mere end nødvendigt, og smør lidt tykkere.',
  'Rolig energi i dag. Lad ikke køen stresse dig.',
  'En ven har brug for en bolle. Det kan være dig selv.',
  'Mod er at bestille det, du ikke plejer.',
  'I dag smager ting bedre, hvis du går hen til dem.',
  'Lad være med at planlægge. Bollen finder dig.',
  'Dit humør er sprødt udenpå og blødt indeni.',
  'Små glæder tæller dobbelt i dag.',
  'Den første bid afgør dagen. Tag den langsomt.',
  'Du er i flow. Følg duften.',
  'Vent ikke på det perfekte øjeblik. Bagerens ovn er allerede varm.',
  'Hold fast i det, der virker: bolle, smør, ost.',
];

export const INTROS = [
  'Bollerne peger mod',
  'Dagens tur går til',
  'Ovnen siger',
  'Duften leder dig til',
  'Dit sted i dag er',
  'Hvis du kun når ét sted, så tag',
  'Lad benene gå mod',
  'Dagens bagerkort lander på',
  'Skæbnen bestiller hos',
  'Smør og held findes hos',
  'Kig forbi',
  'I dag er det',
];

export const PRICE_LINES = [
  'Hold dig under {n} kr.',
  'Lad ikke regningen komme over {n} kr.',
  'En bolle til under {n} kr. er et godt tegn.',
  'Pengepungen siger: under {n} kr.',
  'Er prisen under {n} kr., så sig ja.',
  'Dagens budget er under {n} kr.',
  'Tallet i dag er {n} kr. Gå ikke over.',
  'Bollen skal koste mindre end {n} kr.',
  'Under {n} kr. holder humøret højt.',
  'Hold bollen under {n} kr., så holder maven.',
  'Pris under {n} kr. giver ekstra held.',
  'Betal gerne under {n} kr. i dag.',
];

export const CHEESES = [
  'Dagens ost er gammel Gouda. Lad den smelte lidt.',
  'Dagens ost er Havarti. Mildt, men med mening.',
  'Dagens ost er Comté. Tag den uden at forklare dig.',
  'Dagens ost er Vesterhavsost. Den belønner tålmodighed.',
  'Dagens ost er Danbo. Klassisk og uden dikkedarer.',
  'Dagens ost er Cheddar. Skarp, så du kan mærke dagen.',
  'Dagens ost er Emmenthaler. Hullerne er plads til held.',
  'Dagens ost er Klovborg. Giv den plads på bollen.',
  'Dagens ost er Høost. Den rækker langt.',
  'Dagens ost er Smørost. Smør i to lag.',
  'Dagens ost er Rød krystal. Fortjener et langsomt bid.',
  'Dagens ost er Fyrtårnsost. Den lyser vejen.',
];

export const DISTRICTS = [
  'Nørrebro',
  'Østerbro',
  'Vesterbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Nordvest',
  'Christianshavn',
  'Valby',
  'Sydhavn',
  'Charlottenlund',
  'Kastrup',
];

export const PRICE_STEPS = [40, 45, 50, 55, 60, 70];
