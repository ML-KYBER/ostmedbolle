import { state } from '../core/state.js';

const TEXT = {
  laast: 'Lås op med Face ID først.',
  stille: 'Studio har ligget stille i fem minutter og er låst. Lås op med Face ID.',
  skiftet: 'Holdets nøgle er skiftet. Lås op igen med Face ID.',
  'uden-prf':
    'Denne enhed kan ikke låse op. Kladder og private noter kræver en telefon med Face ID.',
  venter:
    'Denne enhed venter på adgang. Bed et andet medlem om at give den adgang på Hjem. I skal begge se det samme fingeraftryk.',
  bekraeft: 'Holdets fingeraftryk skal sammenlignes på Hjem, før denne enhed kan låse op.',
  motor: 'Denne browser kan ikke låse op endnu.',
  fejl: 'Det lykkedes ikke at låse op. Prøv igen.',
  falsk:
    'Den nøgle, denne enhed fik, er ikke holdets. Bed et andet medlem om at give den adgang igen på Hjem.',
  aftryk:
    'Holdets nøgler på serveren passer ikke med dem, denne enhed kender. Enheden bliver låst. Sig det til de andre.',
};
const FACE_ID_IS_NO_HELP = new Set(['uden-prf', 'bekraeft', 'motor', 'aftryk']);

export class LockedError extends Error {
  constructor(reason) {
    super(TEXT[reason] ?? TEXT.laast);
    this.name = 'LockedError';
    this.code = 'laast';
    this.reason = reason;
  }
}

export const lockReason = () => state.lockReason ?? 'laast';

export const lockMessage = () => (state.locked ? TEXT[lockReason()] : '');

export const canUnlock = () => state.locked && !FACE_ID_IS_NO_HELP.has(lockReason());
