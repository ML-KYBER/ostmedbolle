import { state } from '../front/state.js';
import {
  answerConsent,
  consentChoice,
  consented,
  consentWords,
  holdConsent,
  markConsentShown,
  openConsentPolicy,
} from '../privacy/consent.js';
import { openDialogue, roomForDialogue } from './dialogue.js';

const SPEAKER = 'Tælleren';
const PORTRAIT = 'taeller';
const THANKS = { ja: 'Tak. Så tæller jeg dig med.', nej: 'Helt i orden. Du bliver ikke talt.' };
const THANKS_MS = 1600;
const NOT_COUNTED = 'Jeg tæller dig ikke med, for din browser kan ikke gemme dit\u00a0valg.';
const POLICY_POLL_MS = 400;

let asking = null;
let lastWords = Promise.resolve();

function waitForPolicy(box) {
  box.aside(true);
  const poll = () => {
    if (state.privacyOpen || document.documentElement.classList.contains('privat-ind'))
      return setTimeout(poll, POLICY_POLL_MS);
    const given = consentChoice();
    if (given) box.close(given);
    else box.aside(false);
  };
  setTimeout(poll, POLICY_POLL_MS);
}

const tellNotCounted = () =>
  openDialogue({
    speaker: SPEAKER,
    portrait: PORTRAIT,
    text: NOT_COUNTED,
    choices: [{ id: 'luk', label: 'Luk' }],
  });

const question = () => ({
  speaker: SPEAKER,
  portrait: PORTRAIT,
  title: consentWords.heading,
  text: consentWords.body,
  choices: [
    { id: 'ja', label: consentWords.yes },
    { id: 'nej', label: consentWords.no },
  ],
  more: { label: consentWords.more, href: consentWords.href },
});

export const roomForQuestion = () => roomForDialogue(question());

async function ask() {
  holdConsent(true);
  markConsentShown();
  const box = openDialogue({
    ...question(),
    onMore(event) {
      if (!openConsentPolicy()) return;
      event.preventDefault();
      waitForPolicy(box);
    },
  });
  const answer = await box;
  holdConsent(false);
  if (answer !== 'ja' && answer !== 'nej') return null;
  answerConsent(answer);
  if (answer === 'ja' && !consented()) lastWords = tellNotCounted();
  else
    openDialogue({
      speaker: SPEAKER,
      portrait: PORTRAIT,
      text: THANKS[answer],
      autoClose: THANKS_MS,
    });
  return answer;
}

/** Stays until the visitor has read it, and the next one to speak waits for that. */
export const counterIsHeard = () => lastWords;

export function askToCount() {
  const known = consentChoice();
  if (known) return Promise.resolve(known);
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}
