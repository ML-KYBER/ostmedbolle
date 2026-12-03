export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function get() {
  throw new Error('ikke bygget');
}

export function post() {
  throw new Error('ikke bygget');
}

export function onStepUp() {
  throw new Error('ikke bygget');
}
