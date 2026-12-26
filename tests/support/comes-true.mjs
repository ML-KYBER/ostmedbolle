/** Whether something a suite waits for happens in time, as an answer and not as an error. */
export const comesTrue = waiting =>
  waiting.then(
    () => true,
    () => false,
  );
