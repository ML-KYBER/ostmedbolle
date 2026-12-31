import { check, finish, setUp, shared, step } from './common.mjs';
import { aSwappedKey, theFirstMember, theSecondMember } from './comparing-prints.mjs';
import { keepCopy, theServerGoesBack } from './going-back.mjs';
import { nothingStopsAChange } from './hostile.mjs';
import { aMemberComesBack, itGoesOnByItself, theConnectionIsLost } from './interrupted.mjs';
import {
  aMemberIsRemoved,
  dataUnderTheFirstKey,
  nothingIsLost,
  theKeyIsChanged,
} from './new-key.mjs';
import { theLastPhoneIsGone } from './last-phone.mjs';
import { theOldKeyIsWorthless } from './old-key.mjs';
import { theLineForTheSite, theMapIsPublished } from './the-map.mjs';

async function main() {
  shared.t = await setUp();
  try {
    await step('the first member', theFirstMember);
    await step('the second member', theSecondMember);
    await step('a swapped key', aSwappedKey);
    await step('data under the first key', dataUnderTheFirstKey);
    await step('the map is published', theMapIsPublished);
    await step('a member is removed', aMemberIsRemoved);
    await step('the key is changed', theKeyIsChanged);
    await step('nothing is lost', nothingIsLost);
    await step('the line for the site', theLineForTheSite);
    await step('the old key is worthless', theOldKeyIsWorthless);
    await step('a member comes back', aMemberComesBack);
    await step('the connection is lost', theConnectionIsLost);
    await step('it goes on by itself', itGoesOnByItself);
    keepCopy('foer');
    await step('nothing stops a change', nothingStopsAChange);
    await step('the server goes back', theServerGoesBack);
    await step('the last phone is gone', theLastPhoneIsGone);
    check('no page errors', shared.t.errors.length === 0, shared.t.errors.join(' | '));
  } finally {
    await shared.t.close();
  }
  finish();
}

main();
