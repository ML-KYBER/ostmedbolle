/** Waits until no film between the town and a house is running, on the way in or out. */
export const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.matches('.husintro, .fra-hus-ud'));
