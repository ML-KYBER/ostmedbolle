const LONGEST = 400;
const ONLY = process.env.ONLY?.split(',');

/** With `ONLY=phone,list` a suite runs only the parts whose name holds one of the words. */
export const wanted = name => !ONLY || ONLY.some(word => name.includes(word));

const explain = detail => {
  if (detail === undefined || detail === '') return '';
  const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
  return `: ${text.slice(0, LONGEST)}`;
};

/** Counts the checks of one suite, prints the ones that fail and ends with the exit code. */
export const createSuite = () => {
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
    process.exit(failed ? 1 : 0);
  };

  const failures = () => failed;

  return { check, begin, part, finish, failures };
};
