/** Puts stand-ins in place of the hand gestures, which hand the page's contract to the test. */
export const stubGestures = context =>
  context.route(/\/bag\/gestures\/(dej|haevning|ovn|skaering|smoer|ost|topping)\.js/, route => {
    const id = route
      .request()
      .url()
      .match(/gestures\/(\w+)\.js/)[1];
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const mount = ctx => { window.__ctx = window.__ctx || {}; window.__ctx['${id}'] = ctx; return () => {}; };`,
    });
  });

export const waitLine = (page, text, timeout = 6000) =>
  page.waitForFunction(
    t =>
      !document.querySelector('#skorpe').hidden &&
      (t === null || document.querySelector('#skorpe-tekst').textContent === t),
    text,
    { timeout },
  );
