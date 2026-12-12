const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(hover: none) and (pointer: coarse)');
const DOOR = 0.8125;
const VISITED = 'bmo-gade';
const SPOT = 'bmo-gade-x';
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const copenhagenMonth = now =>
  +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', month: 'numeric' }).format(
    now,
  );

const read = (storage, key) => {
  try {
    return storage.getItem(key);
  } catch (error) {
    return null;
  }
};
const write = (storage, key, value) => {
  try {
    storage.setItem(key, value);
  } catch (error) {}
};

export function setupGade(section) {
  const strip = section.querySelector('.gade-strip');
  if (!strip) return null;
  const list = strip.querySelector('.univers-kort');
  const houses = [...list.children];
  const links = houses.map(item => item.querySelector('a'));
  const last = houses.length - 1;
  const walker = section.querySelector('.bollenaut');
  const prev = section.querySelector('.gade-pil.venstre');
  const next = section.querySelector('.gade-pil.hoejre');
  const skyline = section.querySelector('.gade-skyline');
  const fore = section.querySelector('.gade-forgrund');
  const props = [...fore.children];
  const capsule = document.querySelector('footer .mini');
  const calm = reduced.matches;
  let anchors = [];
  let maxScroll = 0;
  let home = 0;
  let current = -1;
  let sx = 0;
  let ox = 0;
  let targetP = 0;
  let targetOx = 0;
  let drive = false;
  let written = -1;
  let lastP = 0;
  let started = false;
  let loop = 0;
  let stopTimer = 0;
  let settleTimer = 0;
  let touching = false;
  let walked = false;

  const position = () => (drive ? targetP : sx + ox);
  const nearest = p =>
    anchors.reduce(
      (best, anchor, i) => (Math.abs(anchor - p) < Math.abs(anchors[best] - p) ? i : best),
      0,
    );

  const measure = () => {
    const stripLeft = strip.getBoundingClientRect().left;
    const width = links[0].offsetWidth;
    const share = parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3;
    home = section.clientWidth * share;
    anchors = links.map(link =>
      Math.round(
        link.getBoundingClientRect().left - stripLeft + strip.scrollLeft + width * DOOR - home,
      ),
    );
    maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
    sx = strip.scrollLeft;
  };

  const spread = () => {
    if (!capsule) return;
    const rate = calm ? 0 : 1.35;
    const view = section.clientWidth;
    const start = section.getBoundingClientRect().left;
    const layer = fore.getBoundingClientRect().left;
    const cap = capsule.getBoundingClientRect();
    const capLeft = cap.left - start - 16;
    const capRight = cap.right - start + 16;
    const half = walker.getBoundingClientRect().width / 2 + 8;
    const reach = rate ? (rate * (anchors[1] - anchors[0])) / 2 : view / 2;
    const stops = anchors.map(anchor => {
      const scroll = clamp(anchor, 0, maxScroll);
      return { slide: rate * scroll, guide: home + anchor - scroll };
    });
    props.forEach(prop => {
      prop.style.removeProperty('--fx');
      prop.style.removeProperty('display');
    });
    const spots = props.map(prop => {
      const box = prop.getBoundingClientRect();
      return { base: box.left - layer, size: box.width };
    });
    const taken = [];
    props.forEach((prop, n) => {
      const { base, size } = spots[n];
      const free = x =>
        taken.every(([a, b]) => x + size + 24 < a || x > b + 24) &&
        stops.every(({ slide, guide }) => {
          const at = x - slide;
          if (at + size <= 0 || at >= view) return true;
          const clearCapsule = at + size < capLeft || at > capRight;
          const clearWalker = at + size < guide - half || at > guide + half;
          return clearCapsule && clearWalker;
        });
      for (let d = 0; d <= reach; d += 4) {
        const move = [d, -d].find(offset => free(base + offset));
        if (move === undefined) continue;
        prop.style.setProperty('--fx', `${move}px`);
        taken.push([base + move, base + move + size]);
        return;
      }
      prop.style.display = 'none';
    });
  };

  const render = () => {
    const p = sx + ox;
    if (!calm) {
      skyline.style.transform = `translate3d(${-sx * 0.28}px,0,0)`;
      fore.style.transform = `translate3d(${-sx * 1.35}px,0,0)`;
    }
    if (Math.abs(ox) < 0.5) walker.style.removeProperty('left');
    else walker.style.left = `calc(var(--gaa) + ${ox.toFixed(1)}px)`;
    const i = nearest(p);
    if (i !== current) {
      houses[current]?.classList.remove('taendt');
      current = i;
      houses[i].classList.add('taendt');
      prev.classList.toggle('skjult', i === 0);
      next.classList.toggle('skjult', i === last);
    }
    if (!started) {
      started = true;
      lastP = p;
    } else if (Math.abs(p - lastP) > 0.2) {
      if (!walked) {
        walked = true;
        next.classList.remove('vink');
      }
      if (!calm) {
        walker.classList.add('gaar');
        walker.classList.toggle('baglaens', p < lastP);
        clearTimeout(stopTimer);
        stopTimer = setTimeout(() => walker.classList.remove('gaar'), 170);
      }
      lastP = p;
    }
  };

  const ease = (from, to) => {
    const d = to - from;
    return Math.abs(d) < 0.6 ? to : from + Math.sign(d) * Math.max(1, Math.abs(d) * 0.13);
  };
  const step = () => {
    loop = 0;
    let done;
    if (drive) {
      const p = ease(sx + ox, targetP);
      done = p === targetP;
      sx = clamp(p, 0, maxScroll);
      ox = p - sx;
      written = sx;
      strip.scrollLeft = sx;
    } else {
      ox = ease(ox, targetOx);
      done = ox === targetOx;
    }
    render();
    if (!done) loop = requestAnimationFrame(step);
    else {
      drive = false;
      strip.classList.remove('styret');
    }
  };
  const run = () => {
    if (!loop) loop = requestAnimationFrame(step);
  };
  const walkTo = (p, instant = false) => {
    targetP = Math.round(clamp(p, Math.min(0, anchors[0]), Math.max(maxScroll, anchors[last])));
    drive = true;
    written = strip.scrollLeft;
    if (coarse.matches) strip.classList.add('styret');
    if (instant || calm) {
      if (loop) cancelAnimationFrame(loop);
      loop = 0;
      sx = clamp(targetP, 0, maxScroll);
      ox = targetP - sx;
      written = sx;
      strip.scrollLeft = sx;
      drive = false;
      render();
      strip.classList.remove('styret');
      return;
    }
    run();
  };
  const goTo = (i, instant = false) => walkTo(anchors[clamp(i, 0, last)], instant);
  const stepHouse = direction => goTo(nearest(position()) + direction);
  const settle = () => {
    if (touching) return;
    const i = nearest(sx + ox);
    if (coarse.matches) {
      targetOx = anchors[i] - sx;
      run();
    } else goTo(i);
  };

  strip.addEventListener(
    'scroll',
    () => {
      const now = strip.scrollLeft;
      if (!touching && Math.abs(now - written) < 1.5) {
        sx = now;
        return;
      }
      drive = false;
      strip.classList.remove('styret');
      sx = now;
      targetOx = 0;
      render();
      run();
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 180);
    },
    { passive: true },
  );
  strip.addEventListener('touchstart', () => (touching = true), { passive: true });
  const released = () => {
    touching = false;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 240);
  };
  strip.addEventListener('touchend', released, { passive: true });
  strip.addEventListener('touchcancel', released, { passive: true });

  let cooldown = 0;
  let wheelTimer = 0;
  section.addEventListener(
    'wheel',
    event => {
      if (calm || coarse.matches || event.ctrlKey) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (event.target.closest('dialog, .nyhed, .privat')) return;
      if (section.getBoundingClientRect().top > 2) return;
      const dy = event.deltaY;
      const p = position();
      if (dy < 0 && p <= anchors[0] + 1) return;
      if (dy > 0 && p >= anchors[last] - 1) return;
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      if (event.deltaMode !== 0 || Math.abs(dy) >= 40) {
        if (now - cooldown < 380) return;
        cooldown = now;
        clearTimeout(wheelTimer);
        stepHouse(Math.sign(dy));
        return;
      }
      walkTo(clamp(p + dy * 1.1, anchors[0], anchors[last]));
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => goTo(nearest(targetP)), 160);
    },
    { passive: false },
  );

  const inView = () => {
    const rect = section.getBoundingClientRect();
    return rect.top < innerHeight * 0.5 && rect.bottom > innerHeight * 0.5;
  };
  addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (section.inert || !inView()) return;
    if (
      event.target instanceof Element &&
      event.target.closest('input, textarea, select, [contenteditable], dialog, .nyhed, .privat')
    )
      return;
    const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (direction) {
      event.preventDefault();
      stepHouse(direction);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      goTo(event.key === 'Home' ? 0 : last);
    }
  });

  prev.addEventListener('click', () => stepHouse(-1));
  next.addEventListener('click', () => stepHouse(1));

  list.addEventListener('focusin', event => {
    const link = event.target.closest('a');
    const i = links.indexOf(link);
    if (i >= 0 && link.matches(':focus-visible')) goTo(i);
  });

  const visited = () => {
    try {
      const seen = JSON.parse(read(localStorage, VISITED));
      return Array.isArray(seen) ? seen : [];
    } catch (error) {
      return [];
    }
  };
  const stamp = () => {
    const seen = visited();
    houses.forEach((item, i) =>
      item.classList.toggle('besoegt', seen.includes(links[i].getAttribute('href'))),
    );
  };
  const remember = i => {
    const href = links[i].getAttribute('href');
    const seen = visited();
    if (!seen.includes(href)) write(localStorage, VISITED, JSON.stringify([...seen, href]));
    write(sessionStorage, SPOT, String(i));
  };

  list.addEventListener('click', event => {
    const link = event.target.closest('a.hus');
    if (!link) return;
    const i = links.indexOf(link);
    remember(i);
    if (link.getAttribute('href').startsWith('kort/')) return;
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      calm
    )
      return;
    event.preventDefault();
    houses[current]?.classList.remove('taendt');
    current = i;
    houses[i].classList.add('taendt', 'ind');
    setTimeout(() => location.assign(link.href), 360);
  });
  addEventListener('pagehide', () => {
    if (current >= 0) write(sessionStorage, SPOT, String(current));
  });
  addEventListener('pageshow', event => {
    if (event.persisted) houses.forEach(item => item.classList.remove('ind'));
  });

  const setSeason = () => {
    const month = copenhagenMonth(new Date());
    section.classList.toggle('vinter', month === 12 || month <= 2);
    section.classList.toggle('jul', month === 12);
  };
  setSeason();
  setInterval(setSeason, 60000);
  addEventListener('visibilitychange', () => !document.hidden && setSeason());

  new IntersectionObserver(
    entries =>
      section.classList.toggle(
        'vaagen',
        entries.some(entry => entry.isIntersecting),
      ),
    { threshold: 0.25 },
  ).observe(section);

  const footer = document.querySelector('footer');
  const tail = () => {
    const pad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    section.style.setProperty('--hale', `${Math.round(footer.offsetHeight + pad)}px`);
  };
  const place = () => {
    tail();
    measure();
    spread();
    if (current >= 0) goTo(current, true);
    else render();
  };
  addEventListener('resize', place);
  new ResizeObserver(place).observe(footer);
  tail();
  if (document.fonts?.ready) document.fonts.ready.then(place);
  stamp();
  measure();
  spread();
  const spot = read(sessionStorage, SPOT);
  if (spot !== null && +spot >= 0 && +spot <= last) goTo(+spot, true);
  else {
    goTo(0, true);
    if (!calm) next.classList.add('vink');
  }
  walker.classList.remove('gaar');
  return { goTo, anchors: () => anchors, current: () => current };
}
