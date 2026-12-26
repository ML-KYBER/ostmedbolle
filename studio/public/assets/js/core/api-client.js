export class ApiError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.wait = Number.isInteger(extra.vent) ? extra.vent : null;
    this.field = extra.felt ?? null;
  }
}

export const OFFLINE = 'Der er ingen forbindelse.';

let stepUpHandler = null;
let stepUpRunning = null;

export function onStepUp(fn) {
  stepUpHandler = typeof fn === 'function' ? fn : null;
}

async function send(action, init, query = {}) {
  const params = new URLSearchParams({ h: action });
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) params.set(name, String(value));
  }
  let response;
  try {
    response = await fetch(`/api.php?${params}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
    });
  } catch {
    throw new ApiError(0, 'net');
  }
  let body;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (response.ok && body?.ok === true) {
    const rest = { ...body };
    delete rest.ok;
    return rest;
  }
  const error = new ApiError(
    response.status,
    typeof body?.fejl === 'string' ? body.fejl : 'server',
    body ?? {},
  );
  if (error.status === 401 && error.code === 'ind') {
    window.dispatchEvent(new CustomEvent('studio-signed-out'));
  }
  throw error;
}

export function shortFailure(error, otherwise) {
  if (error instanceof ApiError && error.code === 'net') return `${OFFLINE} Prøv igen.`;
  if (error instanceof ApiError && error.status === 429) return 'Prøv igen om lidt.';
  return otherwise;
}

function stepUp() {
  stepUpRunning ??= Promise.resolve()
    .then(() => stepUpHandler())
    .then(
      passed => passed === true,
      () => false,
    )
    .finally(() => {
      stepUpRunning = null;
    });
  return stepUpRunning;
}

async function request(action, init, query) {
  try {
    return await send(action, init, query);
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 403 ||
      error.code !== 'trin' ||
      !stepUpHandler
    ) {
      throw error;
    }
    if (!(await stepUp())) throw error;
    return send(action, init, query);
  }
}

export function get(action, params = {}) {
  return request(action, { method: 'GET' }, params);
}

export function post(action, body = {}) {
  return request(action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
