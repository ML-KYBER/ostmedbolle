import { check, finish, setUp, shared, step } from './common.mjs';
import { aSwappedKey, theFirstMember, theSecondMember } from './comparing-prints.mjs';

async function main() {
  shared.t = await setUp();
  try {
    await step('the first member', theFirstMember);
    await step('the second member', theSecondMember);
    await step('a swapped key', aSwappedKey);
    check('no page errors', shared.t.errors.length === 0, shared.t.errors.join(' | '));
  } finally {
    await shared.t.close();
  }
  finish();
}

main();
