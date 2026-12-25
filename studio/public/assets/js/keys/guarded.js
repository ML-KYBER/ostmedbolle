export function guarded(run, ...args) {
  let result;
  try {
    result = run(...args);
  } catch (error) {
    reportError(error);
    return;
  }
  if (result && typeof result.then === 'function') result.then(undefined, reportError);
}
