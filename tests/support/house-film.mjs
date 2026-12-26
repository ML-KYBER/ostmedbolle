/** The film that carries a visitor into a house takes the page over while it runs. */
export const filmOver = page =>
  page.waitForFunction(() => !document.documentElement.classList.contains('husintro'));
