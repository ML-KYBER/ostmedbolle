import { ApiError } from '../core/api-client.js';

const QUICK_REFUSAL = 600;

const TEXT = {
  klar: '',
  venter: 'Venter på Face ID.',
  afbrudt: 'Det blev afbrudt. Tryk igen, når du er klar.',
  fejl: 'Det lykkedes ikke. Prøv igen.',
  ingen:
    'Denne enhed har ingen passkey til Studio. Brug den telefon, du oprettede adgang med, eller bed om en invitation.',
  ustoettet: 'Denne browser kan ikke bruge passkeys. Åbn Studio i Safari eller Chrome.',
  ofte: 'For mange forsøg. Prøv igen om lidt.',
  net: 'Ingen forbindelse. Prøv igen.',
  ude: 'Du er logget ud. Log ind igen for at fortsætte.',
  'ud-fejl': 'Du er ikke logget ud, for Studio svarede ikke. Genindlæs siden, og log ud igen.',
  'invit-fejl': 'Invitationen virker ikke. Den er brugt eller udløbet. Bed om en ny.',
  'invit-findes': 'Denne enhed har allerede en passkey til Studio. Log ind i stedet.',
};

export function message(key, wait) {
  if (key === 'ofte' && Number.isInteger(wait)) {
    const minutes = Math.max(1, Math.ceil(wait / 60));
    return `For mange forsøg. Prøv igen om ${minutes} ${minutes === 1 ? 'minut' : 'minutter'}.`;
  }
  return TEXT[key] ?? TEXT.fejl;
}

export function failure(error) {
  if (!(error instanceof ApiError)) return 'fejl';
  if (error.status === 0) return 'net';
  if (error.status === 429) return 'ofte';
  return 'fejl';
}

export function refusal(error, elapsed) {
  if (error?.name === 'NotAllowedError') return elapsed < QUICK_REFUSAL ? 'ingen' : 'afbrudt';
  if (error?.name === 'AbortError') return 'afbrudt';
  if (error?.name === 'InvalidStateError') return 'invit-findes';
  return 'fejl';
}
