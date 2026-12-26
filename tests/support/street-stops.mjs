export const walkToStop = (page, selector) =>
  page.evaluate(async selector => {
    const stops = [...document.querySelectorAll('.univers-kort .uk')];
    const { walkTo } = await import('/assets/js/street/street.js');
    return walkTo(stops.indexOf(document.querySelector(selector)));
  }, selector);

export const press = (page, phone, selector) =>
  phone ? page.locator(selector).tap() : page.locator(selector).click();
