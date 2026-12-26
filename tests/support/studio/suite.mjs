import { setTimeout as sleep } from 'node:timers/promises';
import { createSuite } from '../suite.mjs';

/** A suite whose parts may throw: the throw is a failed check and the next part still runs. */
export const createStudioSuite = () => {
  const suite = createSuite();
  const step = async (name, fn) => {
    try {
      await fn();
    } catch (error) {
      const where = String(error.stack)
        .split('\n')
        .find(line => line.includes('/tests/studio/'));
      suite.check(name, false, `${String(error.message).split('\n')[0]} ${where?.trim() ?? ''}`);
    }
  };
  return { ...suite, step };
};

/** Asks again until the answer is the right one, or gives the last answer when the time is up. */
export const poll = async (ask, ms = 5000, isRight = Boolean) => {
  const end = Date.now() + ms;
  for (;;) {
    const answer = await ask();
    if (isRight(answer) || Date.now() > end) return answer;
    await sleep(80);
  }
};
