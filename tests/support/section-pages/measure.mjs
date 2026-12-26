const installProbes = () => {
  const probes = (window.__probes = {});

  probes.house = (heroBox, after) => {
    if (after && after.display !== 'none') {
      const w = parseFloat(after.width);
      const h = parseFloat(after.height);
      const l = parseFloat(after.left);
      const b = parseFloat(after.bottom);
      return {
        x: heroBox.x + l,
        r: heroBox.x + l + w,
        y: heroBox.bottom - b - h,
        b: heroBox.bottom - b,
        image: after.backgroundImage,
      };
    }
    return null;
  };

  probes.cloud = (heroBox, before) => {
    if (!before || !heroBox) return null;
    const layer = (value, i) => (value || '').split(/,\s*(?![^()]*\))/)[i] || '';
    const size = layer(before.backgroundSize, 1).trim().split(/\s+/);
    const pos = layer(before.backgroundPosition, 1).trim().split(/\s+/);
    const cw = parseFloat(before.width);
    const w = parseFloat(size[0]);
    const h = (w * 90) / 200;
    const px = v => (v.endsWith('%') ? ((cw - w) * parseFloat(v)) / 100 : parseFloat(v));
    const py = v => (v.endsWith('%') ? 0 : parseFloat(v));
    const top = heroBox.y + parseFloat(before.top);
    const x = px(pos[0]);
    return { x, r: x + w, y: top + py(pos[1]), b: top + py(pos[1]) + h };
  };

  probes.firstGap = heroBox => {
    const FIRST = {
      boersen: '.tape',
      indeks: '.blok',
      bydel: '.blok',
      horoskop: '.tegn-knap',
    };
    const firstEl = document.querySelector(FIRST[location.pathname.split('/')[1]] || 'main > *');
    const move = firstEl ? getComputedStyle(firstEl) : null;
    const lift = move
      ? new DOMMatrix(move.transform === 'none' ? undefined : move.transform).m42 +
        (move.translate === 'none' ? 0 : parseFloat(move.translate.split(' ')[1] || 0))
      : 0;
    const firstGap =
      firstEl && heroBox ? firstEl.getBoundingClientRect().top - lift - heroBox.bottom : null;
    return firstGap;
  };
};

export const measure = async page => {
  await page.evaluate(installProbes);
  return page.evaluate(() => {
    const rect = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom };
    };
    const hero = document.querySelector('.hero');
    const h1 = document.querySelector('h1');
    const bar = document.querySelector('.topbar');
    const logo = document.querySelector('.hjem');
    const menu = document.querySelector('.sm-knap');
    const pseudo = (el, which) => (el ? getComputedStyle(el, which) : null);
    const after = pseudo(hero, '::after');
    const before = pseudo(hero, '::before');
    const caps = [...document.querySelectorAll('body *')]
      .filter(el => el.offsetParent !== null && el.textContent.trim())
      .filter(el => getComputedStyle(el).textTransform === 'uppercase')
      .map(el => el.className || el.tagName)
      .slice(0, 5);
    const heroBox = hero && hero.getBoundingClientRect();
    const textRect = el => {
      if (!el) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return { x: r.x, y: r.y, r: r.right, b: r.bottom };
    };
    const house = window.__probes.house(heroBox, after);
    return {
      cloud: window.__probes.cloud(heroBox, hero && before),
      firstGap: window.__probes.firstGap(heroBox),
      iw: innerWidth,
      ih: innerHeight,
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      bar: rect(bar),
      barPosition: bar && getComputedStyle(bar).position,
      logo: rect(logo),
      logoHref: logo && new URL(logo.href).pathname,
      menu: rect(menu),
      main: rect(document.querySelector('main')),
      hero: rect(hero),
      h1: rect(h1),
      h1Size: h1 && parseFloat(getComputedStyle(h1).fontSize),
      h1Text: textRect(h1),
      h1Words: h1 && h1.textContent.trim(),
      heading: rect(document.querySelector('.fase-titel')),
      leadText: textRect(document.querySelector('.hero .lead')),
      house,
      sky: before && before.backgroundImage,
      heroAnimation: before && before.animationName,
      houseAnimation: after && after.animationName,
      caps,
      sideIn: document.querySelectorAll('.side-in').length,
      dark: document.documentElement.classList.contains('dark'),
    };
  });
};
