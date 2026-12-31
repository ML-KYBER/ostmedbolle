export const state = {
  member: null,
  passkey: null,
  locked: true,
  lockReason: null,
  print: null,
  pending: 0,
  checks: null,
};

const listeners = new Set();

export function update(patch) {
  Object.assign(state, patch);
  for (const listener of [...listeners]) listener(state, patch);
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
