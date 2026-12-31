import { check, finish, setUp, shared, step } from './common.mjs';
import { theFirstMember } from './comparing-prints.mjs';
import {
  aDraftOnTheScreen,
  aNoteThatNobodyLeft,
  aNoteWithoutAnAnswer,
  aPrivateNoteOnTheScreen,
  aReviewWithANote,
  aTouchKeepsItOpen,
} from './idle.mjs';
import { aNoteChangedElsewhere, aNoteWrittenDuringASave } from './notes.mjs';

async function main() {
  shared.t = await setUp();
  try {
    await step('the first member', theFirstMember);
    await step('a review with a note', aReviewWithANote);
    await step('a touch keeps it open', aTouchKeepsItOpen);
    await step('a note that nobody left', aNoteThatNobodyLeft);
    await step('a note without an answer', aNoteWithoutAnAnswer);
    await step('a note written during a save', aNoteWrittenDuringASave);
    await step('a note changed elsewhere', aNoteChangedElsewhere);
    await step('a draft on the screen', aDraftOnTheScreen);
    await step('a private note on the screen', aPrivateNoteOnTheScreen);
    check('no page errors', shared.t.errors.length === 0, shared.t.errors.join(' | '));
  } finally {
    await shared.t.close();
  }
  finish();
}

main();
