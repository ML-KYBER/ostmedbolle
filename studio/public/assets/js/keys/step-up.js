import { ApiError, post } from '../core/api-client.js';
import { unlock } from './e2e-keys.js';
import { guarded } from './guarded.js';
import { authenticate } from './passkey.js';
import { failure, message, refusal } from './sign-in-messages.js';
import { openStepUpSheet } from './step-up-sheet.js';

let open = null;

async function attemptStepUp(signal) {
  try {
    const { valg } = await post('trin-start');
    if (signal?.aborted) return false;
    const began = performance.now();
    let result;
    try {
      result = await authenticate(valg, signal);
    } catch (error) {
      return message(refusal(error, performance.now() - began));
    }
    await post('trin-slut', { svar: result.response });
    if (result.prf) guarded(unlock, result.prf);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return false;
    return message(failure(error), error?.wait);
  }
}

export function stepUp() {
  open ??= openStepUpSheet(attemptStepUp).finally(() => {
    open = null;
  });
  return open;
}
