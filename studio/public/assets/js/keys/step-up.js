import { ApiError, post } from '../core/api-client.js';
import { unlock } from './e2e-keys.js';
import { guarded } from './guarded.js';
import { authenticate } from './passkey.js';
import { failure, message, refusal } from './sign-in-messages.js';
import { openStepUpSheet } from './step-up-sheet.js';

const running = new Map();
let last = Promise.resolve();

async function attemptStepUp(kind, signal) {
  try {
    const { valg } = await post('trin-start', { handling: kind });
    if (signal?.aborted) return false;
    const began = performance.now();
    let result;
    try {
      result = await authenticate(valg, signal);
    } catch (error) {
      return message(refusal(error, performance.now() - began));
    }
    await post('trin-slut', { svar: result.response, handling: kind });
    guarded(unlock, result.prf);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return false;
    return message(failure(error), error?.wait);
  }
}

/**
 * Asks for Face ID for one kind of action. Two that ask for the same at once share the answer,
 * and other kinds wait for their turn.
 */
export function stepUp(kind) {
  if (!running.has(kind)) {
    const answer = last
      .then(() => openStepUpSheet(kind, signal => attemptStepUp(kind, signal)))
      .finally(() => running.delete(kind));
    last = answer.catch(() => {});
    running.set(kind, answer);
  }
  return running.get(kind);
}
