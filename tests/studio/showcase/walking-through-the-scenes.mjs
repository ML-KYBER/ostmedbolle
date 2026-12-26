import {
  SCENES,
  activeIndex,
  check,
  isOpen,
  openByClick,
  openPage,
  ringAnywhere,
  waitClosed,
} from './common.mjs';

const shared = {};

async function itOpensOnTheFirstScene() {
  check(
    `${shared.label}: nothing of the showcase loads before the click`,
    !shared.requests.some(file =>
      /showcase\.(js|css)$|showcase-(review|screens|more|frames|data)/.test(file),
    ),
    shared.requests.filter(file => file.includes('showcase')).join(','),
  );
  shared.before = shared.requests.length;
  await openByClick(shared.page);
  check(`${shared.label}: opens`, await isOpen(shared.page));
  check(
    `${shared.label}: click puts focus on the dialog`,
    await shared.page.evaluate(() => document.activeElement?.id === 'fremvis'),
  );
  check(
    `${shared.label}: no ring after a click`,
    (await ringAnywhere(shared.page)) === null,
    await ringAnywhere(shared.page),
  );
  check(
    `${shared.label}: ${SCENES} scenes`,
    (await shared.page.locator('.fremvis-scene').count()) === SCENES,
  );
  check(`${shared.label}: first scene active`, (await activeIndex(shared.page)) === 0);
  check(
    `${shared.label}: says the data is made up`,
    (await shared.page.locator('#fremvis .fremvis-top .sub').textContent()) ===
      'Portalen er bygget og i luften. Navne og tal her er opdigtede.',
  );
  const demo = await shared.page.evaluate(() => {
    const line = document.querySelector('#fremvis .fremvis-demo');
    const box = line.getBoundingClientRect();
    const dots = [...document.querySelectorAll('#fremvis .fremvis-prikker i')];
    const sentences = document.querySelectorAll(
      '#fremvis :is(.fremvis-top .sub, .fremvis-demo) > span',
    );
    return {
      text: line.textContent,
      link: line.querySelector('a').getAttribute('href'),
      inView: box.bottom <= document.getElementById('fremvis').getBoundingClientRect().bottom,
      underDots: dots.every(dot => dot.getBoundingClientRect().bottom < box.top),
      whole: [...sentences].every(span => span.getBoundingClientRect().height < 30),
    };
  });
  check(
    `${shared.label}: says where to ask for a demo`,
    demo.text === 'Vil du have en demo af den rigtige portal? Skriv til kontakt@ostmedbolle.dk.' &&
      demo.link === 'mailto:kontakt@ostmedbolle.dk',
    JSON.stringify(demo),
  );
  check(
    `${shared.label}: demo line under the dots, each sentence on one line`,
    demo.inView && demo.underDots && demo.whole,
    JSON.stringify(demo),
  );
  const scriptCover = await shared.page.evaluate(() => {
    const map = JSON.parse(
      document.querySelector('script[type="importmap"]').textContent,
    ).integrity;
    const scripts = performance
      .getEntriesByType('resource')
      .map(entry => new URL(entry.name).pathname)
      .filter(file => file.endsWith('.js'));
    const style = document.getElementById('fremvis-stil');
    return {
      missing: scripts.filter(
        file =>
          !map[file] &&
          file !== '/assets/js/core/theme-early.js' &&
          file !== '/assets/js/core/site-transition.js',
      ),
      styleIntegrity: Boolean(style.integrity),
    };
  });
  check(
    `${shared.label}: every script is in the integrity list`,
    scriptCover.missing.length === 0,
    scriptCover.missing.join(','),
  );
  check(`${shared.label}: the stylesheet carries integrity`, scriptCover.styleIntegrity);
}

async function everySceneCanBeReached() {
  for (let index = 1; index < SCENES; index += 1) {
    await shared.page.keyboard.press('ArrowRight');
    await shared.page.waitForTimeout(shared.phone ? 450 : 80);
    if ((await activeIndex(shared.page)) !== index) {
      check(
        `${shared.label}: arrow key reaches scene ${index}`,
        false,
        await activeIndex(shared.page),
      );
      break;
    }
  }
  check(
    `${shared.label}: arrow keys reach the last scene`,
    (await activeIndex(shared.page)) === SCENES - 1,
  );
  check(
    `${shared.label}: next is off on the last`,
    await shared.page.locator('.fremvis-pil.naeste').isDisabled(),
  );
  await shared.page.keyboard.press('Home');
  await shared.page.waitForTimeout(shared.phone ? 500 : 80);
  check(`${shared.label}: Home goes back`, (await activeIndex(shared.page)) === 0);

  let dotsOk = true;
  for (let index = SCENES - 1; index >= 0; index -= 1) {
    await shared.page.locator('.fremvis-prikker button').nth(index).click();
    await shared.page.waitForTimeout(shared.phone ? 500 : 60);
    if ((await activeIndex(shared.page)) !== index) dotsOk = false;
  }
  check(`${shared.label}: every scene by dot`, dotsOk);

  const messages = await shared.page.evaluate(() =>
    [...document.querySelectorAll('#fremvis .fv-toast')].map(toast => {
      const screen = toast.offsetParent;
      const bar = screen.querySelector('.faner');
      const barTop = bar?.offsetHeight ? bar.offsetTop : screen.clientHeight;
      return {
        share: toast.offsetHeight / screen.clientHeight,
        gap: barTop - toast.offsetTop - toast.offsetHeight,
      };
    }),
  );
  check(
    `${shared.label}: the messages are slim and clear of the tab bar`,
    messages.length === 2 && messages.every(({ share, gap }) => share < 0.15 && gap >= 0),
    JSON.stringify(messages),
  );

  if (!shared.phone) {
    let listOk = true;
    for (let index = 0; index < SCENES; index += 1) {
      await shared.page.locator('.fremvis-liste button').nth(index).click();
      if ((await activeIndex(shared.page)) !== index) listOk = false;
      const current = await shared.page
        .locator('.fremvis-liste button')
        .nth(index)
        .getAttribute('aria-current');
      if (current !== 'step') listOk = false;
    }
    check(`${shared.label}: every scene by the list`, listOk);
    await shared.page.locator('.fremvis-liste button').first().click();
    let swipeOk = true;
    for (let index = 1; index < SCENES; index += 1) {
      const box = await shared.page
        .locator('.fremvis-scene.aktiv .fremvis-scene-skaerm')
        .boundingBox();
      await shared.page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
      await shared.page.mouse.down();
      await shared.page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 4 });
      await shared.page.mouse.up();
      if ((await activeIndex(shared.page)) !== index) swipeOk = false;
    }
    check(`${shared.label}: every scene by swipe`, swipeOk, await activeIndex(shared.page));
    await shared.page.locator('.fremvis-liste button').first().click();
    await shared.page.mouse.move(400, 400);
    await shared.page.mouse.wheel(120, 0);
    await shared.page.waitForTimeout(100);
    check(`${shared.label}: a sideways scroll moves on`, (await activeIndex(shared.page)) === 1);
    const listVisible = await shared.page.locator('.fremvis-liste').isVisible();
    check(`${shared.label}: scene names as a list`, listVisible);
    const texts = await shared.page.evaluate(() =>
      [...document.querySelectorAll('.fremvis-tekst')].map(
        node => node.getBoundingClientRect().height,
      ),
    );
    check(
      `${shared.label}: scene text boxes do not change size`,
      new Set(texts.map(Math.round)).size === 1,
      texts.join(','),
    );
  } else {
    check(
      `${shared.label}: no list on phones`,
      !(await shared.page.locator('.fremvis-liste').isVisible()),
    );
    let swipeOk = true;
    for (let index = 1; index < SCENES; index += 1) {
      await shared.page.evaluate(target => {
        const track = document.querySelector('.fremvis-spor');
        track.scrollTo({ left: target * track.clientWidth, behavior: 'instant' });
      }, index);
      await shared.page.waitForTimeout(260);
      if ((await activeIndex(shared.page)) !== index) swipeOk = false;
      const dot = await shared.page
        .locator('.fremvis-prikker button')
        .nth(index)
        .getAttribute('aria-current');
      if (dot !== 'step') swipeOk = false;
    }
    check(`${shared.label}: every scene by swipe`, swipeOk, await activeIndex(shared.page));
    const rows = await shared.page.evaluate(() =>
      [...document.querySelectorAll('.fremvis-tekst')].map(node =>
        Math.round(node.getBoundingClientRect().height),
      ),
    );
    check(
      `${shared.label}: scene text boxes are equally tall`,
      new Set(rows).size === 1,
      rows.join(','),
    );
  }

  shared.frames = await shared.page.evaluate(() =>
    [...document.querySelectorAll('.fv-ramme')].every(
      node => node.inert && node.getAttribute('aria-hidden') === 'true',
    ),
  );
}

async function itClosesAsItOpened() {
  check(`${shared.label}: screens are pictures, not controls`, shared.frames);
  const overflow = await shared.page.evaluate(() => {
    const dialog = document.getElementById('fremvis').getBoundingClientRect();
    return [...document.querySelectorAll('.fremvis-scene.aktiv .fv-ramme')]
      .map(node => node.getBoundingClientRect())
      .filter(box => box.left < dialog.left - 1 || box.right > dialog.right + 1).length;
  });
  check(`${shared.label}: the screen fits the dialog`, overflow === 0);

  await shared.page.keyboard.press('Escape');
  await waitClosed(shared.page);
  check(`${shared.label}: Esc closes`, !(await isOpen(shared.page)));
  check(
    `${shared.label}: Esc after a click shows no ring`,
    (await ringAnywhere(shared.page)) === null,
    await ringAnywhere(shared.page),
  );
  const scenesLeft = await shared.page.locator('.fremvis-scene').count();
  check(`${shared.label}: closing clears the screens`, scenesLeft === 0);

  await openByClick(shared.page);
  await shared.page.locator('.fremvis-luk').click();
  await waitClosed(shared.page);
  check(`${shared.label}: the close button closes`, !(await isOpen(shared.page)));
  if (!shared.phone) {
    await openByClick(shared.page);
    await shared.page.mouse.click(8, 8);
    await waitClosed(shared.page);
    check(`${shared.label}: a click outside closes`, !(await isOpen(shared.page)));
  }

  await shared.page.locator('#fremvis-knap').focus();
  await shared.page.keyboard.press('Enter');
  await shared.page.waitForSelector('#fremvis[open] .fremvis-scene.aktiv', { timeout: 6000 });
  await shared.page.waitForTimeout(300);
  const ring = await ringAnywhere(shared.page);
  check(
    `${shared.label}: keyboard open shows the ring inside`,
    ring !== null &&
      (await shared.page.evaluate(() =>
        document.getElementById('fremvis').contains(document.activeElement),
      )),
    ring,
  );
  await shared.page.keyboard.press('Escape');
  await waitClosed(shared.page);
  check(
    `${shared.label}: keyboard close gives focus back`,
    await shared.page.evaluate(() => document.activeElement?.id === 'fremvis-knap'),
  );
  check(`${shared.label}: with its ring`, (await ringAnywhere(shared.page)) !== null);

  if (shared.phone) {
    await openByClick(shared.page);
    await shared.page
      .locator('.fremvis-prikker button')
      .nth(SCENES - 1)
      .click();
    await shared.page.waitForTimeout(700);
    await shared.page.locator('.fremvis-slut button').click();
    await waitClosed(shared.page);
    await shared.page.waitForSelector('#vaern:modal', { timeout: 3000 }).catch(() => {});
    check(
      `${shared.label}: the last button opens the protection list`,
      await shared.page.evaluate(() => document.getElementById('vaern').matches(':modal')),
    );
    check(`${shared.label}: and no ring on its close button`, !(await ringAnywhere(shared.page)));
  }

  const api = shared.requests.slice(shared.before).filter(file => file.endsWith('/api.php'));
  check(`${shared.label}: no request to api.php`, api.length === 0, api.join(','));
  const violations = await shared.page.evaluate(() => window.violations);
  check(
    `${shared.label}: no console or page errors`,
    shared.issues.length === 0,
    shared.issues.join(' | '),
  );
  check(`${shared.label}: no policy violations`, violations.length === 0, violations.join(' | '));
}

export async function checkFlow(browser, base, label, options, { phone }) {
  const { context, page, issues, requests } = await openPage(browser, base, options);
  try {
    shared.label = label;
    shared.requests = requests;
    shared.page = page;
    shared.phone = phone;
    shared.issues = issues;
    await itOpensOnTheFirstScene();
    await everySceneCanBeReached();
    await itClosesAsItOpened();
  } finally {
    await context.close();
  }
}
