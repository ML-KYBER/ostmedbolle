import { check, finish, setUp, shared, step } from './common.mjs';
import { aSwappedKey, theFirstMember, theSecondMember } from './comparing-prints.mjs';
import {
  aMemberIsRemoved,
  dataUnderTheFirstKey,
  nothingIsLost,
  theKeyIsChanged,
} from './new-key.mjs';

async function main() {
  shared.t = await setUp();
  try {
    await step('the first member', theFirstMember);
    await step('the second member', theSecondMember);
    await step('a swapped key', aSwappedKey);
    await step('data under the first key', dataUnderTheFirstKey);
    await step('a member is removed', aMemberIsRemoved);
    await step('the key is changed', theKeyIsChanged);
    await step('nothing is lost', nothingIsLost);
    check('no page errors', shared.t.errors.length === 0, shared.t.errors.join(' | '));
  } finally {
    await shared.t.close();
  }
  finish();
}

main();
