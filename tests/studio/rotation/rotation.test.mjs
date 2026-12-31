import { check, finish, setUp, shared, step } from './common.mjs';
import { aSwappedKey, theFirstMember, theSecondMember } from './comparing-prints.mjs';
import {
  aDraftOnTheScreen,
  aNoteThatNobodyLeft,
  aPrivateNoteOnTheScreen,
  aTouchKeepsItOpen,
} from './idle.mjs';
import { aMemberComesBack, itGoesOnByItself, theConnectionIsLost } from './interrupted.mjs';
import {
  aMemberIsRemoved,
  dataUnderTheFirstKey,
  nothingIsLost,
  theKeyIsChanged,
} from './new-key.mjs';
import { theOldKeyIsWorthless } from './old-key.mjs';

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
    await step('the old key is worthless', theOldKeyIsWorthless);
    await step('a member comes back', aMemberComesBack);
    await step('the connection is lost', theConnectionIsLost);
    await step('it goes on by itself', itGoesOnByItself);
    await step('a touch keeps it open', aTouchKeepsItOpen);
    await step('a note that nobody left', aNoteThatNobodyLeft);
    await step('a draft on the screen', aDraftOnTheScreen);
    await step('a private note on the screen', aPrivateNoteOnTheScreen);
    check('no page errors', shared.t.errors.length === 0, shared.t.errors.join(' | '));
  } finally {
    await shared.t.close();
  }
  finish();
}

main();
