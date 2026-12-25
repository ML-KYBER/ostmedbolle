export const TASK = {
  sael: count => `Stille nu: ${count} af 3 billeder`,
  vrag: count => `Vraget: ${count} af 3 er oppe`,
  storm: count => `Krakosten: ${count} af 3 tud`,
  seks: 'Tud, og følg svaret',
  fund: 'Dér står den',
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
