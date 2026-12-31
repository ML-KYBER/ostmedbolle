import { get, post } from '../core/api-client.js';
import { decode, encode } from '../core/base64url.js';
import { state } from '../core/state.js';
import { concat, hex, randomBytes, sameBytes, wipe } from './bytes.js';
import { unwrap, wrap, x25519Private, x25519Public } from './hybrid-wrap.js';
import { kemPublicKey } from './post-quantum.js';
import { VERSION, aesKey, forget, hkdfBase, openBytes, sealBytes, teamKeys } from './team-key.js';

const PASSKEY = /^[0-9a-f]{16}$/;
const PRINT_SHOWN = 16;

const skAad = passkey => `bmo-studio/v1/enhed-sk|${passkey}`;
const pinAad = passkey => `bmo-studio/v1/aftryk|${passkey}`;
export const holdAad = (nr, passkey) => `bmo-studio/v1/hold|${nr}|${passkey}`;

export async function printOf(...publicKeys) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', concat(...publicKeys)));
}

/** 128 bits, so nobody can make keys of their own with the same print. */
export const shownPrint = print =>
  hex(print.subarray(0, PRINT_SHOWN)).replace(/(.{4})(?=.)/g, '$1 ');

async function ownPublic(bundle) {
  const x = await x25519Public(await x25519Private(bundle.subarray(0, 32)));
  return { x, k: await kemPublicKey(bundle.subarray(32)) };
}

async function ownPasskey() {
  if (PASSKEY.test(state.passkey?.id ?? '')) return state.passkey.id;
  const me = await get('mig');
  if (!me.inde) throw new Error('ind');
  return me.passkey.id;
}

async function deviceBundle(key, passkey) {
  const keys = await get('noegler');
  if (keys.min) {
    return { keys, bundle: await openBytes(key, 1, skAad(passkey), decode(keys.min.sk)) };
  }
  const bundle = randomBytes(96);
  const { x, k } = await ownPublic(bundle);
  const sk = await sealBytes(key, [VERSION], skAad(passkey), bundle);
  try {
    await post('noegler-gem', { x: encode(x), k: encode(k), sk: encode(sk) });
  } catch (error) {
    wipe(bundle);
    if (error?.code !== 'optaget') throw error;
    return deviceBundle(key, passkey);
  }
  return { keys: await get('noegler'), bundle };
}

/** The keys of this device, made the first time. The server has them sealed under Face ID. */
export async function openDevice(prf) {
  const passkey = await ownPasskey();
  const base = await hkdfBase(prf);
  wipe(prf);
  const pinKey = await aesKey(base, 'enhed-aftryk');
  const { keys, bundle } = await deviceBundle(await aesKey(base, 'enhed'), passkey);
  const own = await ownPublic(bundle);
  return { passkey, pinKey, bundle, keys, own, print: await printOf(own.x, own.k) };
}

/** Gives the print of the key it made, or null when another device was first. */
export async function createTeam(device) {
  const nr = device.keys.hold_nr + 1;
  const secret = randomBytes(32);
  let print = null;
  try {
    const team = await teamKeys(secret, nr, true);
    const { ed, ml } = team.publics;
    const hold = await wrap(secret, device.own, holdAad(nr, device.passkey));
    forget(team);
    await post('hold-opret', { hold: encode(hold), ed: encode(ed), ml: encode(ml) });
    print = await printOf(ed, ml);
  } catch (error) {
    if (error?.code !== 'optaget') throw error;
  } finally {
    wipe(secret);
  }
  device.keys = await get('noegler');
  return print;
}

/** The team's key out of this device's box, or null when it is not the one the server names. */
export async function teamFromWrap({ keys, bundle, passkey }) {
  const { hold_nr: nr, signatur } = keys;
  let secret;
  try {
    secret = await unwrap(decode(keys.min.hold), bundle, holdAad(nr, passkey));
  } catch (error) {
    if (error?.code === 'motor') throw error;
    return null;
  }
  const team = await teamKeys(secret, nr, true);
  const { ed, ml } = team.publics;
  if (sameBytes(ed, decode(signatur.ed)) && sameBytes(ml, decode(signatur.ml))) return team;
  forget(team);
  return null;
}

/** The print this device has confirmed lies on the server, sealed under Face ID. */
export async function pinMatches({ keys, passkey, pinKey }, print) {
  if (!keys.min.aftryk) return true;
  try {
    return sameBytes(await openBytes(pinKey, 1, pinAad(passkey), decode(keys.min.aftryk)), print);
  } catch {
    return false;
  }
}

export const sealPin = async ({ passkey, pinKey }, print) =>
  encode(await sealBytes(pinKey, [VERSION], pinAad(passkey), print));
