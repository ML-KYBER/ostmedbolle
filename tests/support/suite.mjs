const LONGEST = 400;
const ONLY = process.env.ONLY?.split(',');

/** With `ONLY=phone,list` a suite runs only the parts whose name holds one of the words. */
export const wanted = name => !ONLY || ONLY.some(word => name.includes(word));

const explain = detail => {
  if (detail === undefined || detail === '') return '';
  const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
  return `: ${text.slice(0, LONGEST)}`;
};

let watching = false;
let ended = false;

// A promise that never settles lets Node leave with 0, and the checks after it are lost.
const watchTheEnd = () => {
  if (watching) return;
  watching = true;
  process.once('exit', code => {
    if (ended || code) return;
    console.log('FAIL the suite ended before finish()');
    process.exitCode = 1;
  });
};

/** For a suite that cannot run here: `node --test` then counts it as skipped, not as passed. */
export const skip = async (name, reason) => {
  ended = true;
  const { test } = await import('node:test');
  await test(name, { skip: reason }, () => {});
};

/** Counts the checks of one suite, prints the ones that fail and ends with the exit code. */
export const createSuite = () => {
  watchTheEnd();
  let passed = 0;
  let failed = 0;
  let title = '';

  const count = (name, condition, detail) => {
    if (condition) passed++;
    else failed++;
    if (!condition) console.log(`FAIL ${name}${explain(detail)}`);
    else if (process.env.VERBOSE) console.log(`ok   ${name}`);
    return Boolean(condition);
  };
  const check = (name, condition, detail) => count(`${title}${name}`, condition, detail);

  /** Names the part that the next checks belong to. */
  const begin = name => {
    title = `${name}: `;
  };
  /** A check for one part, for parts that run at the same time. */
  const part = name => (what, condition, detail) => count(`${name}: ${what}`, condition, detail);

  const finish = () => {
    if (!passed && !failed) check('something was checked', false, ONLY);
    console.log(`${passed} passed, ${failed} failed`);
    ended = true;
    process.exit(failed ? 1 : 0);
  };

  const failures = () => failed;

  return { check, begin, part, finish, failures };
};
