import { ApiError, get, post } from './api-client.js';
import { notify } from './shell.js';
import { publishNow } from './publish.js';

export const CHANGED = 'studio-places-changed';

let cache = null;

export const known = () => cache;

export function announce() {
  window.dispatchEvent(new CustomEvent(CHANGED));
}

export async function loadPlaces() {
  cache = (await get('steder')).steder;
  return cache;
}

export function districts() {
  return [...new Set((cache ?? []).map(place => place.by))].sort((a, b) =>
    a.localeCompare(b, 'da'),
  );
}

export async function publishQuietly() {
  try {
    await publishNow();
  } catch (error) {
    return;
  }
}

export function failureText(error) {
  if (error instanceof ApiError && error.code === 'net') {
    return 'Der er ingen forbindelse. Prøv igen.';
  }
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  if (error instanceof ApiError && error.code === 'trin') {
    return 'Face ID blev ikke bekræftet. Ændringen er ikke gemt.';
  }
  if (error instanceof ApiError && error.status === 422) {
    return 'Det kan ikke gemmes sådan. Tjek feltet og prøv igen.';
  }
  return 'Det lykkedes ikke. Prøv igen.';
}

export async function commit(action, body, text, onUndone) {
  const reply = await post(action, body);
  const undo = reply.aendring
    ? async () => {
        await post('fortryd', { aendring: reply.aendring });
        announce();
        await onUndone?.();
        publishQuietly();
      }
    : undefined;
  notify(text, { undo });
  announce();
  publishQuietly();
  return reply;
}
