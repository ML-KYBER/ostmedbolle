const LOCAL = ['127.0.0.1', 'localhost'];

/** Lets the tests reach the parts of a drawn scene. Only on a developer's own machine. */
export const giveTestsAccess = (name, parts) => {
  if (LOCAL.includes(location.hostname)) window[name] = parts;
};
