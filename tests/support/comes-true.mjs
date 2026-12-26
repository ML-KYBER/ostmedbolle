/** Whether something a suite waits for happens in time, as an answer and not as an error. */
export const comesTrue = waiting =>
  waiting.then(
    () => true,
    () => false,
  );

/** Asks the page again until it has an answer, and gives null when the time is up. */
export const until = async (page, test, arg, timeout = 15_000) => {
  const end = Date.now() + timeout;
  for (;;) {
    const answer = await page.evaluate(test, arg).catch(() => null);
    if (answer) return answer;
    if (Date.now() > end) return null;
    await page.waitForTimeout(50);
  }
};
