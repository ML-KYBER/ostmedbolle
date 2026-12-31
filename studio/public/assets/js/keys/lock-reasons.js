import { state } from '../core/state.js';

const TEXT = {
  laast: 'Lås op med Face ID først.',
  stille: 'Studio låste sig selv efter fem minutter uden brug. Lås op med Face ID.',
  skiftet: 'Holdets nøgle er skiftet. Lås op igen med Face ID.',
  'uden-prf':
    'Denne enhed kan ikke låse op. Kladder og private noter kræver en telefon med Face ID.',
  venter:
    'Denne enhed venter på adgang. Bed et andet medlem om at give den adgang på Hjem. I skal begge se det samme fingeraftryk.',
  bekraeft: 'Holdets fingeraftryk skal sammenlignes på Hjem, før denne enhed kan låse op.',
  aeldre:
    'Serveren er gået tilbage til en ældre nøgle. Holdets fingeraftryk skal sammenlignes på Hjem, før denne enhed kan låse op.',
  motor: 'Denne browser kan ikke låse op endnu.',
  fejl: 'Det lykkedes ikke at låse op. Prøv igen.',
  falsk:
    'Den nøgle, denne enhed fik, er ikke holdets. Bed et andet medlem om at give den adgang igen på Hjem.',
  aftryk:
    'Holdets nøgler på serveren passer ikke med dem, denne enhed kender. Enheden bliver låst. Sig det til de andre.',
};
const QUESTIONS = new Set(['bekraeft', 'aeldre']);
const FACE_ID_IS_NO_HELP = new Set([...QUESTIONS, 'uden-prf', 'motor', 'aftryk']);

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

/** The key is here, and waits for the member to compare its print. */
export const isAsking = () => state.locked && QUESTIONS.has(lockReason());

export const canUnlock = () => state.locked && !FACE_ID_IS_NO_HELP.has(lockReason());
