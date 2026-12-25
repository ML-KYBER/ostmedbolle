import { browning, browningBand, proofWindow } from '../bake/rules.js';

export const STEP_LINES = {
  dej: 'Dejen bestemmer det meste. Vælg ikke i blinde.',
  haevning: 'Tid gør godt. For meget tid gør det ikke.',
  ovn: 'Nu tæller hvert minut. Ovnen tilgiver ikke.',
  skaering: 'Hel, halv eller ristet. Det kan mærkes bagefter.',
  smoer: 'Smør er ingen skam. Men der er grænser.',
  ost: 'Osten er hele pointen. Skær den med omtanke.',
  topping: 'Et sidste drys, eller lad være. Jeg dømmer ikke.',
};

export const HAT_LINES = {
  fest: 'En festhat klokken fem om morgenen. Det er mod.',
  bager: 'Bagerhue. Så kan vi tale sammen, du og jeg.',
  nisse: 'Nissehue? Jeg bager ikke kun til jul. Men fint.',
  viking: 'En vikingehjelm. Rør ikke mit mel med den.',
  ost: 'Ostehat. Der ved jeg, hvor du står.',
  krone: 'En krone i mit bageri. Mel på den, så er du en af os.',
};

export const REACTION_LINES = {
  sunken: 'Der røg luften. Den stod for længe.',
  raw: 'Rå i midten. Ovnen ville gerne have haft mere tid.',
  black: 'Sort og røg. Det er ikke en bolle, det er kul.',
  thick: 'Otte millimeter ost. Det er en mur, ikke en skive.',
  nobutter: 'Uden smør. Modigt. Jeg siger ikke mere.',
  melted: 'Smeltet smør på ristet bolle. Nu ved du, hvad du laver.',
};

const BLACK_BANDS = ['svedet', 'braendt'];
const THICKEST = 8;

const ofTheOven = bake => {
  const band = browningBand(browning(bake)).id;
  if (band === 'raa') return 'raw';
  return BLACK_BANDS.includes(band) ? 'black' : null;
};

const ofTheButter = bake => {
  if (bake.butter === 0) return 'nobutter';
  return bake.butter === 3 && bake.cut === 2 ? 'melted' : null;
};

const REACTIONS = {
  haevning: {
    after: ['proof'],
    to: bake => (bake.proof > proofWindow(bake.dough)[1] ? 'sunken' : null),
  },
  ovn: { after: ['temp', 'minutes'], to: ofTheOven },
  smoer: { after: ['butter'], to: ofTheButter },
  ost: { after: ['thickness'], to: bake => (bake.thickness === THICKEST ? 'thick' : null) },
};

export const reactionFor = (stepId, bake, picked) => {
  const reaction = REACTIONS[stepId];
  return reaction?.after.some(field => picked.has(field)) ? reaction.to(bake) : null;
};
