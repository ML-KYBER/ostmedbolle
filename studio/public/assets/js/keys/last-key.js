const NAME = 'studio-holdnoegle';

/** The highest number of a team key this browser has used. Only a server that went back has less. */
export function lastKey() {
  try {
    return Number(localStorage.getItem(NAME)) || 0;
  } catch {
    return 0;
  }
}

export function rememberKey(nr) {
  try {
    if (nr) localStorage.setItem(NAME, String(nr));
  } catch {
    return;
  }
}
