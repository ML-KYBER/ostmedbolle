export const STEP_IDS = ['dej', 'haevning', 'ovn', 'skaering', 'smoer', 'ost', 'topping'];
export const CHIP_FIELDS = {
  dej: 'dough',
  skaering: 'cut',
  smoer: 'butter',
  ost: 'cheese',
  topping: 'topping',
};
export const PLAN = {
  dough: 2,
  proof: 7,
  temp: 215,
  minutes: 14,
  cut: 2,
  butter: 3,
  cheese: 1,
  thickness: 6,
  topping: 3,
};
export const SCORE_LIKE = /\d,\d/;

export const ready = async (page, address, hash = '') => {
  await page.goto(`${address}/bag/${hash}`);
  await page.waitForFunction(() => document.querySelector('#spil')?.dataset.lage, null, {
    timeout: 30000,
  });
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase);
  return page.locator('#spil').getAttribute('data-lage');
};

export const phase = page => page.locator('#spil').getAttribute('data-fase');
export const dialogueButton = id => `.dialogue:not(.ud) .dialogue-knap[data-valg="${id}"]`;

export const answer = async (page, id) => {
  await page.waitForSelector(dialogueButton(id), { timeout: 15000 });
  await page.click(dialogueButton(id));
  await page.waitForSelector('.dialogue', { state: 'detached', timeout: 5000 });
};

export const stepIs = (page, id, timeout) =>
  page.waitForFunction(i => document.querySelector('#spil').dataset.trin === i, id, { timeout });

export const setSlider = (page, field, value) =>
  page.evaluate(
    ([field, value]) => {
      const input = document.querySelector(`input[data-field="${field}"]`);
      input.value = String(value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    [field, value],
  );

export const doStep = async (page, id, plan) => {
  await stepIs(page, id);
  if (CHIP_FIELDS[id]) {
    const field = CHIP_FIELDS[id];
    await page.click(`.chip[data-field="${field}"][data-value="${plan[field]}"]`);
  }
  if (id === 'haevning') await setSlider(page, 'proof', plan.proof);
  if (id === 'ovn') {
    await setSlider(page, 'temp', plan.temp);
    await setSlider(page, 'minutes', plan.minutes);
  }
  if (id === 'ost') await setSlider(page, 'thickness', plan.thickness);
};

export const bakeAll = async (page, plan = PLAN) => {
  await answer(page, 'start');
  for (const id of STEP_IDS) {
    await doStep(page, id, plan);
    await page.click('#naeste');
  }
  await page.waitForFunction(() => document.querySelector('#spil').dataset.fase === 'dom');
  await page.waitForSelector(dialogueButton('videre'), { timeout: 20000 });
};
