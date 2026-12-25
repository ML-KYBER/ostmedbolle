import { state } from '../core/state.js';
import { SIM_VERSION, STEP, createRecorder } from './sim/core.js';
import { scoreApi } from '../scores/api.js';

const TOKEN_WAIT = 2500;
const DRAIN_WAIT = 10000;

const sims = {};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const codeError = code => Object.assign(new Error(code), { code });

export const loadSim = id =>
  sims[id]
    ? Promise.resolve()
    : import(`./sim/${id}.js`).then(sim => {
        sims[id] = sim;
      });

async function fetchStart(id) {
  try {
    return await Promise.race([
      scoreApi({ action: 'start', game: id }),
      wait(TOKEN_WAIT).then(() => null),
    ]);
  } catch {
    return null;
  }
}

function randomSeed() {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0];
}

export async function beginRun(run, head, emit) {
  const start = await fetchStart(run.id);
  run.token = start && start.token;
  run.head = head;
  run.recorder = createRecorder(
    sims[run.id],
    { seed: start ? start.seed : randomSeed(), ...head },
    emit,
  );
  run.game = run.recorder.game;
}

export const createRun = id => ({
  id,
  token: null,
  head: null,
  recorder: null,
  game: null,
  acc: 0,
  seq: 0,
  outbox: [],
  sending: false,
  failed: null,
  over: false,
  dropped: false,
});

async function pump(run) {
  if (run.sending) return;
  run.sending = true;
  let delay = 500;
  while (run.outbox.length && !run.failed && !run.dropped) {
    const body = run.outbox[0];
    try {
      await scoreApi(body, body.p === 1);
      run.outbox.shift();
      delay = 500;
    } catch (error) {
      if (error.code) run.failed = error.code;
      else {
        await wait(delay);
        delay = Math.min(8000, delay * 2);
      }
    }
  }
  run.sending = false;
}

function send(run, flags) {
  const chunk = run.recorder.take();
  if (!run.token) return;
  const body = {
    action: 'chunk',
    game: run.id,
    token: run.token,
    seq: run.seq++,
    end: chunk.end,
    ev: chunk.ev,
    ...flags,
  };
  if (body.seq === 0) body.head = { v: SIM_VERSION, ...run.head };
  run.outbox.push(body);
  pump(run);
}

export function queueInput(code, ...args) {
  const run = state.game;
  if (run && run.recorder && !run.over) run.recorder.queue(code, ...args);
}

export function advanceRun(run, dt) {
  if (!run.recorder) return;
  run.acc += dt;
  while (run.acc >= STEP) {
    run.acc -= STEP;
    if (run.over) {
      run.game.step();
      continue;
    }
    run.recorder.step();
    if (run.game.over) {
      run.over = true;
      send(run, { done: 1 });
    } else if (run.recorder.due()) send(run, {});
  }
}

export function pauseRun(run, on) {
  if (!run || !run.recorder || run.over) return;
  send(run, on ? { p: 1 } : {});
  if (on && Object.hasOwn(sims[run.id].INPUTS, 'u')) run.recorder.queue('u');
}

export function releaseKeys(run) {
  if (run && run.recorder && !run.over && Object.hasOwn(sims[run.id].INPUTS, 'u'))
    run.recorder.queue('u');
}

export function dropRun(run) {
  if (run) run.dropped = true;
}

export async function submitRun(run, name, kode) {
  if (!run.token) throw codeError('offline');
  const deadline = Date.now() + DRAIN_WAIT;
  while (run.outbox.length && !run.failed && Date.now() < deadline) {
    pump(run);
    await wait(100);
  }
  if (run.failed) throw codeError(run.failed);
  if (run.outbox.length) throw codeError('unsent');
  return scoreApi({ action: 'submit', game: run.id, token: run.token, name, kode });
}
