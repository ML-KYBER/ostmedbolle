/** A click that means "go there", and not "open it in a tab of its own". */
export const isPlainClick = event =>
  !(event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
