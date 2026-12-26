export const pageChecks = check => {
  const indexPage = async (label, page, phone) => {
    const doubled = await page.evaluate(() => {
      const text =
        document.body.innerText +
        [...document.querySelectorAll('[aria-label]')]
          .map(e => e.getAttribute('aria-label'))
          .join(' ');
      return (text.match(/.{0,24}kr\.\..{0,12}/g) || []).join(' | ');
    });
    check(label + ' no text says "kr.."', doubled === '', doubled);
    check(
      label + ' Menu instead of link pills',
      (await page.locator('.topbar > nav').count()) === 0 &&
        (await page.locator('.sm-knap').count()) === 1,
    );
    if (!phone) {
      const pair = await page.evaluate(() => {
        const blocks = [...document.querySelectorAll('.blok')];
        const tops = blocks.map(b => Math.round(b.getBoundingClientRect().top + scrollY));
        const lefts = blocks.map(b => Math.round(b.getBoundingClientRect().left));
        return { tops, lefts };
      });
      check(label + ' cards in two columns', new Set(pair.lefts).size === 2, JSON.stringify(pair));
    }
    check(
      label + ' table scroll box is focusable',
      (await page.locator('.rul[tabindex="0"][aria-label]').count()) === 1,
    );
  };

  const horoscopePage = async (label, page, phone) => {
    if (phone) return;
    const layout = await page.evaluate(() => {
      const t = document.getElementById('tegn').getBoundingClientRect();
      const h = document.getElementById('horo').getBoundingClientRect();
      return { tr: t.right, hx: h.x, ht: h.top, ih: innerHeight, hb: h.bottom, tt: t.top };
    });
    check(label + ' signs left, reading right', layout.tr <= layout.hx, JSON.stringify(layout));
    check(
      label + ' reading card starts above the fold',
      layout.ht < layout.ih * 0.5,
      JSON.stringify(layout),
    );
  };

  const exchangePage = async (label, page, phone) => {
    const box = await page.evaluate(() => {
      const el = document.querySelector('.tavle-ramme');
      const th = document.querySelector('.tavle thead th');
      const cs = getComputedStyle(el);
      return {
        overflowY: cs.overflowY,
        maxH: cs.maxHeight,
        h: el.getBoundingClientRect().height,
        tab: el.getAttribute('tabindex'),
        label: el.getAttribute('aria-label'),
        sticky: getComputedStyle(th).position,
        bg: getComputedStyle(th).backgroundColor,
        rowH: document.querySelector('.raekke').getBoundingClientRect().height,
        ih: innerHeight,
      };
    });
    if (!phone) {
      check(
        label + ' Kurstavlen is a scroll box',
        box.overflowY === 'auto' && box.h <= box.ih * 0.7 + 2,
        JSON.stringify(box),
      );
      check(label + ' scroll box is focusable and labelled', box.tab === '0' && !!box.label);
      check(
        label + ' sticky head is opaque',
        box.sticky === 'sticky' && /^rgb\(/.test(box.bg),
        box.bg,
      );
    } else {
      check(label + ' phone rows are two lines', box.rowH <= 112, box.rowH);
      check(
        label + ' no trapped scroll on phones',
        box.overflowY !== 'auto' && box.overflowY !== 'scroll',
        box.overflowY,
      );
    }
  };

  const reportPage = async (label, page) => {
    const info = await page.evaluate(() => {
      const rects = sel => [...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect());
      const textRects = sel =>
        [...document.querySelectorAll(sel)].map(e => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return range.getBoundingClientRect();
        });
      const text = textRects(
        '.slide.aktiv .lille, .slide.aktiv .stor, .slide.aktiv .tekst, .slide.aktiv .start-knap, .slide.aktiv .note',
      );
      const stickers = rects('.slide.aktiv .pynt');
      const hit = stickers.filter(s =>
        text.some(
          t =>
            s.left < t.right - 4 &&
            s.right > t.left + 4 &&
            s.top < t.bottom - 4 &&
            s.bottom > t.top + 4,
        ),
      );
      const icons = rects('.ikon');
      const iconHit = stickers.filter(s =>
        icons.some(
          t => s.left < t.right && s.right > t.left && s.top < t.bottom && s.bottom > t.top,
        ),
      );
      return {
        hit: hit.length,
        iconHit: iconHit.length,
        stickers: stickers.length,
        ikonShadow: getComputedStyle(document.querySelector('.ikon')).boxShadow,
      };
    });
    check(label + ' stickers stay off the text', info.hit === 0, JSON.stringify(info));
    check(label + ' stickers stay off the icons', info.iconHit === 0, JSON.stringify(info));
    check(
      label + ' icons follow the buttons (hard shadow)',
      info.ikonShadow !== 'none',
      info.ikonShadow,
    );
  };

  const ownChecks = {
    indeks: indexPage,
    horoskop: horoscopePage,
    boersen: exchangePage,
    regnskab: reportPage,
  };

  return ownChecks;
};
