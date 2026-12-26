import { check, openByClick, openPage } from './common.mjs';

export async function checkPair(browser, base, label, options) {
  const { context, page } = await openPage(browser, base, options);
  try {
    const width = options.viewport.width;
    const [shield, eye, login] = await Promise.all(
      ['#vaern-knap', '#fremvis-knap', '#ind-knap'].map(selector =>
        page.locator(selector).boundingBox(),
      ),
    );
    if (width < 900) {
      check(`${label}: both buttons show`, shield && eye);
      check(
        `${label}: same width`,
        shield && eye && Math.abs(shield.width - eye.width) < 1,
        JSON.stringify({ shield, eye }),
      );
      check(`${label}: same height`, shield && eye && Math.abs(shield.height - eye.height) < 1);
      check(
        `${label}: a pair`,
        shield && eye && eye.y - (shield.y + shield.height) < 16 && Math.abs(shield.x - eye.x) < 1,
      );
      check(`${label}: touch target`, eye && eye.height >= 44);
    } else {
      check(`${label}: the shield button is hidden`, shield === null);
      check(
        `${label}: the new button sits under the login`,
        eye && login && eye.y > login.y + login.height,
        JSON.stringify({ eye, login }),
      );
      check(
        `${label}: centred under it`,
        eye && login && Math.abs(eye.x + eye.width / 2 - (login.x + login.width / 2)) < 2,
      );
    }
    const label2 = await page.locator('#fremvis-knap').textContent();
    check(`${label}: button text`, label2.trim() === 'Se, hvad Studio kan', label2);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check(`${label}: no sideways scroll on the login`, sideways <= 0, sideways);
    if (width === 320) {
      await openByClick(page);
      const wide = await page.evaluate(() => {
        const dialog = document.getElementById('fremvis');
        return Math.max(
          document.documentElement.scrollWidth - innerWidth,
          dialog.getBoundingClientRect().right - innerWidth,
        );
      });
      check(`${label}: no sideways scroll with the showcase open`, wide <= 0, wide);
      const dots = await page.locator('.fremvis-prikker').boundingBox();
      check(
        `${label}: the dots fit`,
        dots && dots.x >= 0 && dots.x + dots.width <= 320,
        JSON.stringify(dots),
      );
    }
  } finally {
    await context.close();
  }
}

const loneWords = page =>
  page.evaluate(() => {
    const blocks = new Map();
    const walk = document.createTreeWalker(document.getElementById('login'), NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      let block = node.parentElement;
      if (!node.textContent.trim() || !block.checkVisibility()) continue;
      while (getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
      if (!blocks.has(block)) blocks.set(block, []);
      for (const word of node.textContent.matchAll(/[^ \n\t]+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        for (const box of range.getClientRects())
          blocks.get(block).push({ y: box.top + box.height / 2, text: word[0] });
      }
    }
    const lone = [];
    for (const words of blocks.values()) {
      const lines = [];
      for (const { y, text } of words) {
        if (lines.length && Math.abs(lines.at(-1).y - y) < 8) lines.at(-1).text += ` ${text}`;
        else lines.push({ y, text });
      }
      if (lines.length > 1 && lines.at(-1).text.split(/[ \u00a0]/).length < 2)
        lone.push(lines.map(line => line.text).join(' / '));
    }
    return lone;
  });

export async function checkWords(browser, base, label) {
  for (const width of [320, 360, 390, 402, 430, 768, 1024, 1440]) {
    const { context, page } = await openPage(browser, base, { viewport: { width, height: 800 } });
    try {
      const login = await loneWords(page);
      check(`${label} ${width}: no word alone on the login's last lines`, !login.length, login);
      if (width >= 900) continue;
      await page.locator('#vaern-knap').click();
      await page.waitForTimeout(900);
      const list = await loneWords(page);
      check(`${label} ${width}: none in the protection list`, !list.length, list);
    } finally {
      await context.close();
    }
  }
}
