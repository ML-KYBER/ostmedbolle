import { giveTeamKey } from './e2e-keys.js';
import { stepUp } from './step-up.js';

const PASSKEY = /^[0-9a-f]{16}$/;

export async function grant(passkeyId) {
  if (!PASSKEY.test(String(passkeyId))) throw new Error('passkey');
  if (!(await stepUp())) throw new Error('afbrudt');
  return giveTeamKey(passkeyId);
}
