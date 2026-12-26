/** How a suite gets to the street, walks it and waits until the walker stands still. */
const STREET = '/assets/js/street/street.js';

const onPage = (page, work, value) => page.evaluate(work, { ...value, street: STREET });

/** Waits until the welcome has given way to the town, or gives up after a quarter of a minute. */
export const welcomeOver = page =>
  page
    .waitForFunction(
      () =>
        !['velkomst', 'velk-port', 'velk-rejs'].some(name =>
          document.documentElement.classList.contains(name),
        ),
      null,
      { timeout: 15_000 },
    )
    .catch(() => {});

/** Brings the town to the top of the window at once, without the page's glide. */
export const scrollToTown = page =>
  page.evaluate(() => {
    document.documentElement.classList.add('glider');
    scrollTo({
      top: document.querySelector('#univers').getBoundingClientRect().top + scrollY,
      behavior: 'instant',
    });
  });

/** Sends the walker to the stop with this number; `jump` puts him there without the walk. */
export const walkTo = (page, stop, jump = false) =>
  onPage(page, async ({ stop, jump, street }) => (await import(street)).walkTo(stop, jump), {
    stop,
    jump,
  });

/** The same for the stop that matches a selector, such as `.h-kiosk`. */
export const walkToDoor = (page, door, jump = false) =>
  onPage(
    page,
    async ({ door, jump, street }) => {
      const stops = [...document.querySelectorAll('.univers-kort .uk')];
      (await import(street)).walkTo(stops.indexOf(document.querySelector(door)), jump);
    },
    { door, jump },
  );

/** Presses a thing in the town with a finger or with the mouse. */
export const press = (page, phone, selector) =>
  phone ? page.locator(selector).tap() : page.locator(selector).click();

export const currentStop = page =>
  onPage(page, async ({ street }) => (await import(street)).currentStop(), {});

/** Waits until neither the street nor the walker has moved for `quiet` milliseconds. */
export const standStill = (page, { quiet = 600, limit = 9000 } = {}) =>
  page.evaluate(
    ({ quiet, limit }) =>
      new Promise(resolve => {
        const strip = document.querySelector('.gade-strip');
        const walker = document.querySelector('.bollenaut');
        const end = performance.now() + limit;
        let seen = '';
        let since = performance.now();
        const timer = setInterval(() => {
          const now = performance.now();
          const left = Math.round(walker.getBoundingClientRect().left);
          const state = `${Math.round(strip.scrollLeft)} ${left}`;
          if (state !== seen || walker.matches('.gaar, .loeber')) {
            seen = state;
            since = now;
          }
          if (now - since < quiet && now < end) return;
          clearInterval(timer);
          resolve();
        }, 50);
      }),
    { quiet, limit },
  );
