import { get, post } from '../core/api-client.js';
import { decode } from '../core/base64url.js';
import { state } from '../core/state.js';
import { printOf, shownPrint } from './device-keys.js';
import { settled, wrapFor } from './e2e-keys.js';
import { stepUp } from './step-up.js';

const publicKeys = ({ x, k }) => ({ x: decode(x), k: decode(k) });

async function printOfDevice(item) {
  const { x, k } = publicKeys(item);
  return shownPrint(await printOf(x, k));
}

/** The devices that wait for the team's key, and whether the team has to change it. */
export async function teamStatus() {
  await settled();
  if (state.locked) return { waiting: [], exposed: false };
  const keys = await get('noegler');
  if (keys.min?.hold_nr !== keys.hold_nr) return { waiting: [], exposed: false };
  const waiting = await Promise.all(
    keys.mangler.map(async item => ({
      passkey: item.passkey,
      navn: item.navn,
      enhed: item.enhed,
      print: await printOfDevice(item),
    })),
  );
  return { waiting, exposed: keys.skift };
}

/**
 * Gives a device the team's key. The two members have compared its print, so the keys are asked for
 * again and have to be the ones with that print.
 */
export async function grant({ passkey, print }) {
  if (!(await stepUp('adgang'))) throw new Error('afbrudt');
  const { mangler } = await get('noegler');
  const device = mangler.find(item => item.passkey === passkey);
  if (!device) throw new Error('mangler');
  if ((await printOfDevice(device)) !== print) throw new Error('aftryk');
  const { nr, box } = await wrapFor(passkey, publicKeys(device));
  await post('hold-pak', { hold_nr: nr, pakker: [{ passkey, hold: box }] });
}
