import { ApiError, get, onStepUp, post } from '../core/api-client.js';
import { lock, unlock } from './e2e-keys.js';
import { guarded } from './guarded.js';
import { startIdleLock } from './idle-lock.js';
import { lastKey, rememberKey } from './last-key.js';
import { authenticate, register, supported } from './passkey.js';
import { failure, message, refusal } from './sign-in-messages.js';
import { stepUp } from './step-up.js';
import { watchRotation } from './team-rotation.js';
import { startShell } from '../core/shell.js';
import { state, update } from '../core/state.js';

const INVITE = /^#invit=([A-Za-z0-9_-]*)$/;

let started = null;
let busy = false;
let signingOut = false;
let inviteCode = null;

const find = id => document.getElementById(id);

function show(key, wait) {
  const waiting = key === 'venter';
  const able = supported() && !waiting;
  find('login').dataset.tilstand = key;
  find('login').setAttribute('aria-busy', String(waiting));
  find('ind-besked').textContent = message(key, wait);
  find('ind-knap').disabled = !able;
  find('invit-knap').disabled = !able;
}

function showError(error) {
  show(failure(error), error?.wait);
}

function closeInvite() {
  inviteCode = null;
  find('invit').hidden = true;
  find('ind-knap').hidden = false;
}

function showLogin(key) {
  document.body.dataset.vis = 'login';
  find('app').hidden = true;
  show(key);
}

/** Without a Face ID just now, `prf` is left out. Null is an authenticator that gave no secret. */
function enterApp(me, prf) {
  if (prf !== undefined) guarded(unlock, prf);
  guarded(update, { member: me.medlem, passkey: me.passkey });
  const showcase = find('fremvis');
  if (showcase?.open) showcase.close();
  const protection = find('vaern');
  if (protection?.matches(':modal')) protection.close();
  document.body.dataset.vis = 'app';
  find('app').hidden = false;
  guarded(startShell);
}

function takeInvite() {
  const match = INVITE.exec(location.hash);
  if (!match) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return match[1];
}

async function openInvite(code) {
  showLogin(supported() ? 'klar' : 'ustoettet');
  if (code.length !== 43) {
    show('invit-fejl');
    return;
  }
  try {
    const { navn } = await post('invit-se', { kode: code });
    inviteCode = code;
    find('invit-navn').textContent = `Velkommen, ${navn}`;
    find('invit').hidden = false;
    find('ind-knap').hidden = true;
    find('invit-knap').focus();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) show('invit-fejl');
    else showError(error);
  }
}

async function prfFromStepUp() {
  try {
    const { valg } = await post('trin-start', { handling: 'laas-op' });
    const result = await authenticate(valg);
    await post('trin-slut', { svar: result.response, handling: 'laas-op' });
    return result.prf;
  } catch {
    return undefined;
  }
}

async function acceptInvite() {
  if (busy || !inviteCode) return;
  busy = true;
  const code = inviteCode;
  show('venter');
  try {
    const { valg } = await post('opret-start', { kode: code });
    let result;
    try {
      result = await register(valg);
    } catch (error) {
      show(refusal(error, Infinity));
      return;
    }
    const enabled =
      result.response.clientExtensionResults?.prf?.enabled === true || result.prf !== null;
    const me = await post('opret-slut', { kode: code, svar: result.response, prf: enabled });
    closeInvite();
    const prf = result.prf ?? (enabled ? await prfFromStepUp() : null);
    show('klar');
    enterApp(me, prf);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      closeInvite();
      show('invit-fejl');
    } else showError(error);
  } finally {
    busy = false;
  }
}

async function signIn() {
  if (busy) return;
  busy = true;
  show('venter');
  try {
    const { valg } = await post('ind-start');
    const began = performance.now();
    let result;
    try {
      result = await authenticate(valg);
    } catch (error) {
      show(refusal(error, performance.now() - began));
      return;
    }
    const me = await post('ind-slut', { svar: result.response });
    show('klar');
    enterApp(me, result.prf);
  } catch (error) {
    showError(error);
  } finally {
    busy = false;
  }
}

async function endSession() {
  const nr = lastKey();
  try {
    await post('ud');
    // The answer empties the browser's storage, and this is no secret.
    rememberKey(nr);
    return true;
  } catch (error) {
    return error instanceof ApiError && error.status === 401;
  }
}

async function signOut() {
  if (signingOut) return;
  signingOut = true;
  const out = await endSession();
  guarded(lock);
  guarded(update, { member: null, passkey: null, pending: 0, checks: null });
  if (out) {
    location.replace(location.pathname);
    return;
  }
  signingOut = false;
  showLogin('ud-fejl');
}

function onSignedOut() {
  if (document.body.dataset.vis !== 'app') return;
  guarded(lock);
  showLogin('ude');
  find('ind-knap').focus();
}

/** The server no longer counts this device among those with the team's key. */
function onKeyRefused() {
  if (!state.locked) guarded(lock, 'skiftet');
}

function onLogoutClick(event) {
  const link = event.target instanceof Element ? event.target.closest('a[href="#login"]') : null;
  if (!link) return;
  event.preventDefault();
  event.stopPropagation();
  signOut();
}

function onHashChange() {
  if (location.hash === '#login') {
    if (document.body.dataset.vis === 'app') signOut();
    else history.replaceState(null, '', location.pathname + location.search);
    return;
  }
  const code = takeInvite();
  if (code !== null) openInvite(code);
}

async function onVisible() {
  if (document.visibilityState !== 'visible' || document.body.dataset.vis !== 'app') return;
  try {
    const me = await get('mig');
    if (!me.inde) onSignedOut();
  } catch {}
}

async function boot() {
  const code = takeInvite();
  if (code !== null) return openInvite(code);
  try {
    const me = await get('mig');
    if (me.inde) {
      enterApp(me);
      return;
    }
    showLogin(supported() ? 'klar' : 'ustoettet');
  } catch (error) {
    showLogin(failure(error));
  }
}

export function startSignIn() {
  if (started) return started;
  onStepUp(stepUp);
  startIdleLock();
  watchRotation();
  find('ind-knap').addEventListener('click', signIn);
  find('invit-knap').addEventListener('click', acceptInvite);
  document.addEventListener('click', onLogoutClick, true);
  window.addEventListener('hashchange', onHashChange);
  window.addEventListener('studio-signed-out', onSignedOut);
  window.addEventListener('studio-key-refused', onKeyRefused);
  document.addEventListener('visibilitychange', onVisible);
  started = boot();
  return started;
}
