import { ApiError, get, onStepUp, post } from '../core/api-client.js';
import { lock, unlock } from './e2e-keys.js';
import { authenticate, register, supported } from './passkey.js';
import { openStepUpSheet } from './step-up-sheet.js';
import { startShell } from '../core/shell.js';
import { update } from '../core/state.js';

const QUICK_REFUSAL = 600;
const INVITE = /^#invit=([A-Za-z0-9_-]*)$/;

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

let started = null;
let busy = false;
let signingOut = false;
let inviteCode = null;
let stepUpOpen = null;

const find = id => document.getElementById(id);

function notBuilt(error) {
  if (error?.message !== 'ikke bygget') reportError(error);
}

function guarded(fn, ...args) {
  let result;
  try {
    result = fn(...args);
  } catch (error) {
    notBuilt(error);
    return;
  }
  if (result && typeof result.then === 'function') result.then(undefined, notBuilt);
}

function message(key, wait) {
  if (key === 'ofte' && Number.isInteger(wait)) {
    const minutes = Math.max(1, Math.ceil(wait / 60));
    return `For mange forsøg. Prøv igen om ${minutes} ${minutes === 1 ? 'minut' : 'minutter'}.`;
  }
  return TEXT[key] ?? TEXT.fejl;
}

function failure(error) {
  if (!(error instanceof ApiError)) return 'fejl';
  if (error.status === 0) return 'net';
  if (error.status === 429) return 'ofte';
  return 'fejl';
}

function refusal(error, elapsed) {
  if (error?.name === 'NotAllowedError') return elapsed < QUICK_REFUSAL ? 'ingen' : 'afbrudt';
  if (error?.name === 'AbortError') return 'afbrudt';
  if (error?.name === 'InvalidStateError') return 'invit-findes';
  return 'fejl';
}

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

function enterApp(me, prf) {
  if (prf) guarded(unlock, prf);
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
    const { valg } = await post('trin-start');
    const result = await authenticate(valg);
    await post('trin-slut', { svar: result.response });
    return result.prf;
  } catch {
    return null;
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

async function signOut() {
  if (signingOut) return;
  signingOut = true;
  let out = false;
  try {
    await post('ud');
    out = true;
  } catch (error) {
    out = error instanceof ApiError && error.status === 401;
  }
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
  stepUpOpen ??= openStepUpSheet(attemptStepUp).finally(() => {
    stepUpOpen = null;
  });
  return stepUpOpen;
}

async function boot() {
  const code = takeInvite();
  if (code !== null) return openInvite(code);
  try {
    const me = await get('mig');
    if (me.inde) {
      enterApp(me, null);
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
  find('ind-knap').addEventListener('click', signIn);
  find('invit-knap').addEventListener('click', acceptInvite);
  document.addEventListener('click', onLogoutClick, true);
  window.addEventListener('hashchange', onHashChange);
  window.addEventListener('studio-signed-out', onSignedOut);
  document.addEventListener('visibilitychange', onVisible);
  started = boot();
  return started;
}
