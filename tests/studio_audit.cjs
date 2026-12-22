'use strict';

const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('./silent.cjs');

const root = path.resolve(__dirname, '..');
const build = path.resolve(process.env.STUDIO_BUILD || path.join(root, 'studio', 'dist'));
const sheetFolder = path.join(root, 'previews', 'studio', 'audit');
const NO_ID = '0123456789abcdef';
const DRAFT = 'abcdef0123456789abcdef0123456789';
const COLUMNS = [
  'side',
  'out',
  'clip',
  'touch',
  'field',
  'cover',
  'unequal',
  'contrast',
  'errors',
  'kbd',
  'focus',
  'order',
  'sheet',
  'motion',
  'shift',
  'task',
];
const PHONES = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
];
const DESKTOPS = [
  [1024, 768],
  [1280, 600],
  [1440, 900],
  [1920, 1080],
  [2560, 1305],
];
const PHONE_SHEET = '390x844';
const DESKTOP_SHEET = '1440x900';

const ROUTES = {
  login: () => null,
  hjem: () => '#hjem',
  'ny-sted': () => '#ny',
  'ny-karakterer': ids => `#ny/${DRAFT}/2?sted=${ids.place}`,
  'ny-detaljer': ids => `#ny/${DRAFT}/3?sted=${ids.place}`,
  'ny-udgiv': ids => `#ny/${DRAFT}/4?sted=${ids.place}`,
  steder: () => '#steder',
  sted: ids => `#sted/${ids.place}`,
  instagram: ids => `#instagram/${ids.visit}`,
  papirkurv: () => '#papirkurv',
  sikkerhed: () => '#sikkerhed',
  mere: () => '#mere',
  eksport: () => '#eksport',
  kort: ids => `#sted/${ids.place}`,
};

const MAP_VIEWS = {
  kort: [
    {
      name: 'ny',
      hash: () => '#ny',
      section: 'ny-',
      host: '#nyt-form .pin',
      prepare: async page => {
        await page.getByRole('button', { name: 'Nyt sted' }).click();
        await page.fill('#f-lat', '55.7012');
        await page.fill('#f-lon', '12.5521');
        await page.locator('#f-lon').blur();
      },
    },
    {
      name: 'sted',
      hash: ids => `#sted/${ids.place}`,
      section: 'sted',
      host: '.sted-pin',
      needsPlace: true,
    },
  ],
};

const screens = process.argv.slice(2).length ? process.argv.slice(2) : ['login', 'hjem'];
for (const name of screens) {
  if (!ROUTES[name]) {
    console.log(`unknown screen ${name}; known: ${Object.keys(ROUTES).join(', ')}`);
    console.log('ok 0, fail 1');
    process.exit(1);
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = Number(process.env.STUDIO_PORT) || (await freePort());
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-audit-'));
  const child = spawn(
    'php',
    [
      '-S',
      `127.0.0.1:${port}`,
      '-t',
      path.join(build, 'public'),
      path.join(root, 'tests', 'studio_router.php'),
    ],
    {
      env: {
        ...process.env,
        STUDIO_DATA: data,
        STUDIO_PORT: String(port),
        PHP_CLI_SERVER_WORKERS: '4',
      },
      stdio: 'ignore',
      detached: true,
    },
  );
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const reachable = await new Promise(resolve => {
      const socket = net.connect(port, '127.0.0.1', () => {
        socket.destroy();
        resolve(true);
      });
      socket.on('error', () => resolve(false));
    });
    if (reachable) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const env = {
    ...process.env,
    STUDIO_TEST: '1',
    STUDIO_DATA: data,
    STUDIO_APP: path.join(build, 'app'),
  };
  return {
    base: `http://localhost:${port}`,
    env,
    token: execFileSync('php', [path.join(root, 'tests', 'studio_session.php'), 'Test A'], {
      env,
      encoding: 'utf8',
    }).trim(),
    stop() {
      process.kill(-child.pid, 'SIGTERM');
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
}

function seed(server) {
  const generator = path.join(root, 'studio', 'places-to-json.mjs');
  if (!fs.existsSync(generator)) return 'places-to-json.mjs is missing';
  const text = execFileSync('node', [generator], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-audit-seed-'));
  const file = path.join(folder, 'steder.json');
  fs.writeFileSync(file, text);
  const result = spawnSync('php', [path.join(build, 'app', 'studio_admin.php'), 'importer', file], {
    env: server.env,
    encoding: 'utf8',
  });
  fs.rmSync(folder, { recursive: true, force: true });
  return result.status === 0
    ? null
    : `importer: ${(result.stdout + result.stderr).trim().slice(0, 160)}`;
}

async function api(server, handling, query = '') {
  const reply = await fetch(`${server.base}/api.php?h=${handling}${query}`, {
    headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `studio=${server.token}` },
  });
  return reply.json();
}

async function findIds(server) {
  const list = (await api(server, 'steder')).steder ?? [];
  if (!list.length) return { place: NO_ID, visit: NO_ID, longest: '' };
  const longest = list.reduce((a, b) => (b.navn.length > a.navn.length ? b : a));
  const place = (await api(server, 'sted', `&id=${longest.id}`)).sted;
  return { place: longest.id, visit: place?.besog?.[0]?.id ?? NO_ID, longest: longest.navn };
}

async function openMap(page, view, tap) {
  await view.prepare?.(page);
  const offer = page.locator(`${view.host} button`, { hasText: 'Vis kortet' });
  if (tap) await offer.tap();
  else await offer.click();
  await page.locator(`${view.host} .pin-knap`).waitFor({ timeout: 30000 });
  return page.evaluate(
    host =>
      new Promise(resolve => {
        const node = document.querySelector(`${host} .pinvaelger`);
        const map = node.map;
        const deadline = performance.now() + 30000;
        const issues = [];
        const check = () => {
          map.once('render', () => {
            if (map.loaded()) {
              const gl = map.getCanvas().getContext('webgl2');
              const width = gl.drawingBufferWidth;
              const height = gl.drawingBufferHeight;
              const pixels = new Uint8Array(width * height * 4);
              gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
              const counts = new Map();
              for (let index = 0; index < pixels.length; index += 16) {
                const key =
                  ((pixels[index] >> 4) << 8) |
                  ((pixels[index + 1] >> 4) << 4) |
                  (pixels[index + 2] >> 4);
                counts.set(key, (counts.get(key) ?? 0) + 1);
              }
              const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
              if (counts.size >= 8 && Math.max(...counts.values()) / total < 0.93) {
                const frame = node.querySelector('.kortflade').getBoundingClientRect();
                const pin = node.querySelector('.pin-knap').getBoundingClientRect();
                const off = Math.hypot(
                  pin.left + pin.width / 2 - (frame.left + frame.width / 2),
                  pin.top + pin.height / 2 - (frame.top + frame.height / 2),
                );
                if (off > 3) issues.push(`pin ${Math.round(off)}px off the map centre`);
                resolve(issues);
                return;
              }
            }
            if (performance.now() > deadline) {
              resolve(['map did not draw']);
              return;
            }
            check();
          });
          map.triggerRepaint();
        };
        check();
      }),
    view.host,
  );
}

function layoutProbe(options) {
  const found = { side: [], out: [], clip: [], touch: [], field: [], unequal: [], contrast: [] };
  const html = document.documentElement;
  const vw = html.clientWidth;
  const shown = el => {
    const style = getComputedStyle(el);
    return (
      style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0
    );
  };
  const label = el => {
    const classes =
      typeof el.className === 'string' && el.className.trim()
        ? `.${el.className.trim().replace(/\s+/g, '.')}`
        : '';
    const text = (el.textContent || '').trim().slice(0, 18);
    return `${el.tagName.toLowerCase()}${classes}${text ? ` "${text}"` : ''}`;
  };
  const ignored = el => el.closest('.sprite, svg, script, style') !== null;
  const scrolls = el => {
    for (
      let parent = el.parentElement;
      parent && parent !== document.body && parent !== html;
      parent = parent.parentElement
    ) {
      const overflow = getComputedStyle(parent).overflowX;
      if (['auto', 'scroll', 'hidden', 'clip'].includes(overflow)) return true;
    }
    return false;
  };

  const sideways = html.scrollWidth - vw;
  if (sideways > 0) found.side.push(`sideways scroll ${sideways}px`);

  const all = [...document.body.querySelectorAll('*')].filter(el => !ignored(el) && shown(el));
  for (const el of all) {
    const rect = el.getBoundingClientRect();
    if ((rect.right > vw + 1 || rect.left < -1) && !scrolls(el))
      found.out.push(`${label(el)} ${Math.round(rect.left)}..${Math.round(rect.right)}`);
    const style = getComputedStyle(el);
    if (style.display === 'inline') continue;
    const ownText = [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim());
    const widget = el.matches(
      '.btn, .tag, .m, .kort, .faner a, .chip, .pille, .dage, .plads, .ikon, .rund, button, [role="button"], .link, .seg a',
    );
    const ellipsis = style.textOverflow === 'ellipsis';
    const clamped = style.webkitLineClamp && style.webkitLineClamp !== 'none';
    if (
      (widget || (ownText && style.overflowX === 'hidden')) &&
      !ellipsis &&
      el.scrollWidth > el.clientWidth + 1
    )
      found.clip.push(`${label(el)} ${el.scrollWidth}>${el.clientWidth}`);
    if (widget && !clamped && style.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 1)
      found.clip.push(`${label(el)} tall ${el.scrollHeight}>${el.clientHeight}`);
  }

  if (options.touch) {
    const selector =
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="switch"], [role="tab"], [tabindex]:not([tabindex="-1"])';
    let targets = [...document.querySelectorAll(selector)].filter(
      el =>
        shown(el) &&
        !el.disabled &&
        !el.closest('[inert], svg') &&
        getComputedStyle(el).display !== 'inline',
    );
    targets = targets.filter(
      el => !targets.some(other => other !== el && (other.contains(el) || el.contains(other))),
    );
    for (const el of targets) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 43.5 || rect.height < 43.5)
        found.touch.push(`${label(el)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
    const group = el =>
      el.closest(
        'nav, ul, ol, [role="group"], [role="tablist"], [role="radiogroup"], .seg, .chips, .faner, .knapper, .raekker',
      );
    const fixed = el => {
      for (let node = el; node; node = node.parentElement) {
        if (getComputedStyle(node).position === 'fixed') return true;
      }
      return false;
    };
    for (let i = 0; i < targets.length; i += 1) {
      for (let j = i + 1; j < targets.length; j += 1) {
        const a = targets[i].getBoundingClientRect();
        const b = targets[j].getBoundingClientRect();
        const gap = Math.hypot(
          Math.max(a.left - b.right, b.left - a.right, 0),
          Math.max(a.top - b.bottom, b.top - a.bottom, 0),
        );
        const same = group(targets[i]) !== null && group(targets[i]) === group(targets[j]);
        const apart = fixed(targets[i]) !== fixed(targets[j]);
        if (gap < 8 && !same && !apart)
          found.touch.push(
            `${label(targets[i])} and ${label(targets[j])} ${gap.toFixed(1)}px apart`,
          );
      }
    }
    for (const el of document.querySelectorAll(
      'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select, textarea',
    )) {
      if (shown(el) && parseFloat(getComputedStyle(el).fontSize) < 16)
        found.field.push(`${label(el)} ${getComputedStyle(el).fontSize}`);
    }
  }

  const rows = new Map();
  for (const el of document.querySelectorAll('.kort, .m')) {
    if (!shown(el) || !el.parentElement) continue;
    const list = rows.get(el.parentElement) ?? new Map();
    list.set(el.offsetTop, [...(list.get(el.offsetTop) ?? []), el]);
    rows.set(el.parentElement, list);
  }
  for (const list of rows.values()) {
    for (const group of list.values()) {
      const heights = group.map(el => el.offsetHeight);
      if (group.length > 1 && Math.max(...heights) - Math.min(...heights) > 1.5)
        found.unequal.push(`${label(group[0])} row heights ${heights.join('/')}`);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const parse = css => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = '#000';
    pen.fillStyle = css;
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
  const over = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    const mix = key => (top[key] * top.a + bottom[key] * bottom.a * (1 - top.a)) / a;
    return { r: mix('r'), g: mix('g'), b: mix('b'), a };
  };
  const luminance = color => {
    const part = value => {
      const unit = value / 255;
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * part(color.r) + 0.7152 * part(color.g) + 0.0722 * part(color.b);
  };
  const background = el => {
    const stack = [];
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') return null;
      const color = parse(style.backgroundColor);
      if (color.a > 0) stack.push(color);
      if (color.a === 1) break;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i -= 1) base = over(stack[i], base);
    return base;
  };
  const seen = new Set();
  for (const el of all) {
    const ownText = [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim());
    if (!ownText || el.disabled || el.closest('[disabled]')) continue;
    const style = getComputedStyle(el);
    let opacity = 1;
    for (let node = el; node; node = node.parentElement)
      opacity *= Number(getComputedStyle(node).opacity);
    const back = background(el);
    if (!back || opacity === 0) continue;
    const color = parse(style.color);
    const text = over({ ...color, a: color.a * opacity }, back);
    const ratio =
      (Math.max(luminance(text), luminance(back)) + 0.05) /
      (Math.min(luminance(text), luminance(back)) + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const key = `${label(el)} ${ratio.toFixed(2)}`;
    if (ratio < need && !seen.has(key)) {
      seen.add(key);
      found.contrast.push(`${key}<${need}`);
    }
  }
  return found;
}

function coverProbe(options) {
  const problems = [];
  const html = document.documentElement;
  html.style.setProperty('--sat', `${options.top}px`);
  html.style.setProperty('--sab', `${options.bottom}px`);
  const shown = el => {
    const style = getComputedStyle(el);
    return (
      style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0
    );
  };
  const content = [...document.querySelectorAll('#indhold, #login')]
    .filter(shown)
    .flatMap(host => [...host.querySelectorAll('*')])
    .filter(
      el =>
        shown(el) &&
        !el.closest('svg, .sprite') &&
        (el.children.length === 0 ||
          [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim())),
    );
  const bars = ['.faner', '#handling']
    .map(selector => document.querySelector(selector))
    .filter(el => el && shown(el) && getComputedStyle(el).position === 'fixed');
  window.scrollTo(0, 0);
  const top = Math.min(...content.map(el => el.getBoundingClientRect().top));
  if (content.length && top < options.top - 0.5)
    problems.push(`content starts ${Math.round(top)}px, under the notch (${options.top}px)`);
  window.scrollTo(0, html.scrollHeight);
  const barTop = bars.length
    ? Math.min(...bars.map(el => el.getBoundingClientRect().top))
    : window.innerHeight - options.bottom;
  const last = Math.max(...content.map(el => el.getBoundingClientRect().bottom));
  if (content.length && last > barTop - 2)
    problems.push(`last content ${Math.round(last)} is under the bar at ${Math.round(barTop)}`);
  for (const bar of bars) {
    for (const part of [bar, ...bar.querySelectorAll('a, button')]) {
      const rect = part.getBoundingClientRect();
      if (rect.height > 0 && rect.bottom > window.innerHeight - options.bottom + 1)
        problems.push(
          `${part.className || part.tagName} ends ${Math.round(rect.bottom)}, under the home indicator`,
        );
    }
  }
  html.style.removeProperty('--sat');
  html.style.removeProperty('--sab');
  window.scrollTo(0, 0);
  return problems;
}

function motionProbe() {
  const moving =
    /^(transform|translate|rotate|scale|top|left|right|bottom|inset|margin|width|height|offset)/;
  return document
    .getAnimations()
    .filter(animation => animation.playState === 'running')
    .map(animation =>
      (animation.effect?.getKeyframes?.() ?? [])
        .flatMap(frame => Object.keys(frame))
        .filter(key => moving.test(key)),
    )
    .filter(keys => keys.length)
    .map(keys => keys.join('+'));
}

async function keyboardProbe(page) {
  const focusable = await page.evaluate(() => {
    const shown = el => {
      const style = getComputedStyle(el);
      return (
        style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0
      );
    };
    window.tabbable = [
      ...document.querySelectorAll(
        'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter(el => shown(el) && !el.disabled && !el.closest('[inert]'));
    document.activeElement?.blur();
    window.scrollTo(0, 0);
    return window.tabbable.length;
  });
  const trail = [];
  const describe = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const rect = el.getBoundingClientRect();
      const hit = document.elementFromPoint(
        Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1),
        Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1),
      );
      const seen =
        rect.top >= -1 &&
        rect.bottom <= innerHeight + 1 &&
        hit !== null &&
        (hit === el || el.contains(hit) || hit.contains(el));
      const first = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
      let fixed = false;
      for (let node = el; node && !fixed; node = node.parentElement) {
        fixed = getComputedStyle(node).position === 'fixed';
      }
      let dx = fixed ? 0 : window.scrollX;
      let dy = fixed ? 0 : window.scrollY;
      let scroller = null;
      for (let node = el.parentElement; node; node = node.parentElement) {
        if (node === document.documentElement || node === document.body) continue;
        dx += node.scrollLeft;
        dy += node.scrollTop;
        const style = getComputedStyle(node);
        if (!scroller && /auto|scroll/.test(style.overflowX + style.overflowY)) scroller = node;
      }
      window.scrollers ??= [];
      if (scroller && !window.scrollers.includes(scroller)) window.scrollers.push(scroller);
      const box = scroller ? window.scrollers.indexOf(scroller) : fixed ? 'fixed' : 'page';
      const region = el.closest(
        '.side, #indhold, .faner, #handling, #login, [role="dialog"], dialog',
      );
      return {
        index: window.tabbable.indexOf(el),
        box,
        left: rect.left + dx,
        right: rect.right + dx,
        top: rect.top + dy,
        view: { left: rect.left, right: rect.right, top: rect.top },
        region: region ? region.id || String(region.className).split(' ')[0] || region.tagName : '',
        seen,
        name: `${el.tagName.toLowerCase()}${first ? `.${first}` : ''} "${(el.textContent || '').trim().slice(0, 14)}"`,
      };
    });
  await page.evaluate(() => window.tabbable[0]?.focus());
  for (let press = 0; press < Math.min(focusable + 4, 200); press += 1) {
    const now = await describe();
    if (press > 0) {
      if (!now) {
        await page.keyboard.press('Tab');
        continue;
      }
      if (trail.length && trail[0].index === now.index) break;
    }
    if (now) trail.push(now);
    await page.keyboard.press('Tab');
  }
  const visited = new Set(trail.map(step => step.index));
  const result = { focus: [], order: [] };
  const missing = await page.evaluate(
    visitedList =>
      window.tabbable
        .map((el, index) =>
          visitedList.includes(index)
            ? null
            : `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : ''} "${(el.textContent || '').trim().slice(0, 14)}"`,
        )
        .filter(Boolean),
    [...visited],
  );
  for (const name of missing) result.focus.push(`not reached ${name}`);
  for (const step of trail)
    if (!step.seen) result.focus.push(`not visible when focused ${step.name}`);
  for (let i = 1; i < trail.length; i += 1) {
    const same = trail[i - 1].box === trail[i].box;
    const previous = same ? trail[i - 1] : { ...trail[i - 1], ...trail[i - 1].view };
    const step = same ? trail[i] : { ...trail[i], ...trail[i].view };
    if (previous.region !== step.region) continue;
    const sameRow = Math.abs(step.top - previous.top) <= 8;
    const above = step.top < previous.top - 8;
    const newColumn = step.left >= previous.right - 4 || step.left >= previous.left + 40;
    if ((sameRow && step.left < previous.left - 4) || (above && !newColumn))
      result.order.push(`${previous.name} then ${step.name}`);
  }
  return result;
}

function openSheets() {
  window.sheetsOpen = () =>
    document.querySelector('dialog:modal') !== null ||
    [
      ...document.querySelectorAll('[role="dialog"]:not(dialog), [role="alertdialog"]:not(dialog)'),
    ].some(node => node.checkVisibility());
  return window.sheetsOpen();
}

async function sheetProbe(page) {
  const problems = [];
  const count = await page.locator('[aria-haspopup="dialog"]:visible').count();
  for (let index = 0; index < Math.min(count, 6); index += 1) {
    const trigger = page.locator('[aria-haspopup="dialog"]:visible').nth(index);
    await trigger.click({ timeout: 2000 }).catch(() => null);
    const opened = await page.waitForFunction(openSheets, null, { timeout: 1500 }).then(
      () => true,
      () => false,
    );
    if (!opened) continue;
    await page.keyboard.press('Escape');
    const closed = await page
      .waitForFunction(() => !(window.sheetsOpen?.() ?? true), null, { timeout: 1000 })
      .then(
        () => true,
        () => false,
      );
    if (!closed) problems.push(`Escape did not close the sheet from trigger ${index}`);
  }
  return problems;
}

async function keyboardUpProbe(page, size) {
  const field = page
    .locator(
      'main input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):visible, main textarea:visible',
    )
    .first();
  if ((await field.count()) === 0) return [];
  const problems = [];
  await page.setViewportSize({ width: size[0], height: Math.round(size[1] * 0.55) });
  await field.focus();
  await page.waitForTimeout(120);
  const view = await page.evaluate(() => {
    const rect = document.activeElement.getBoundingClientRect();
    const bar = document.querySelector('#handling:not([hidden])');
    const button = bar ? bar.querySelector('.btn, button') : null;
    const buttonRect = button ? button.getBoundingClientRect() : null;
    return {
      top: rect.top,
      bottom: rect.bottom,
      height: innerHeight,
      button: buttonRect ? { top: buttonRect.top, bottom: buttonRect.bottom } : null,
    };
  });
  if (view.top < 0 || view.bottom > view.height)
    problems.push(
      `focused field ${Math.round(view.top)}..${Math.round(view.bottom)} outside ${view.height}`,
    );
  if (view.button && (view.button.top < 0 || view.button.bottom > view.height + 1))
    problems.push(
      `main button ${Math.round(view.button.top)}..${Math.round(view.button.bottom)} hidden`,
    );
  await page.setViewportSize({ width: size[0], height: size[1] });
  return problems;
}

async function fluencyProbe(context, page, route) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const other = route === '#hjem' ? '#steder' : '#hjem';
  await page.evaluate(() => {
    window.shifts = 0;
    window.longTasks = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) window.shifts += entry.value;
    }).observe({ type: 'layout-shift', buffered: false });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) window.longTasks.push(entry.duration);
    }).observe({ type: 'longtask', buffered: false });
  });
  const timeChange = target =>
    page.evaluate(
      hash =>
        new Promise(resolve => {
          const start = performance.now();
          const wanted = hash.replace(/^#/, '').split('/')[0];
          location.hash = hash;
          const poll = () => {
            const section = document.querySelector('#indhold > section[data-skaerm]');
            const ready =
              section &&
              section.dataset.skaerm.startsWith(wanted === 'ny' ? 'ny' : wanted) &&
              (section.querySelector('h1, h2') || section.textContent.trim());
            if (ready) requestAnimationFrame(() => resolve(performance.now() - start));
            else if (performance.now() - start > 3000) resolve(3000);
            else requestAnimationFrame(poll);
          };
          poll();
        }),
      target,
    );
  const times = [await timeChange(other), await timeChange(route)];
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.longTasks = [];
  });
  const field = page
    .locator(
      'main input[type="text"]:visible, main input[type="search"]:visible, main textarea:visible',
    )
    .first();
  if ((await field.count()) > 0) {
    await field.focus();
    await page.keyboard.type('Bolle med ost og kaffe', { delay: 15 });
  }
  const tasks = await page.evaluate(
    () => window.longTasks.filter(duration => duration > 50).length,
  );
  const shifts = await page.evaluate(() => window.shifts);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { paint: Math.round(Math.max(...times)), shift: Number(shifts.toFixed(4)), task: tasks };
}

async function run() {
  const server = await startServer();
  const lines = new Map();
  const details = new Map();
  const shots = new Map();
  const notes = [];
  let ids = { place: NO_ID, visit: NO_ID, longest: '' };

  const record = (screen, engine, size, state, theme, key, value, texts) => {
    const id = `${screen}|${engine}|${size}`;
    const row = lines.get(id) ?? { screen, engine, size };
    if (typeof value === 'number') row[key] = (row[key] ?? 0) + value;
    else row[key] = value;
    lines.set(id, row);
    for (const text of texts ?? []) {
      const list = details.get(id) ?? [];
      const entry = `[${state} ${theme}] ${key}: ${text}`;
      if (!list.includes(entry)) list.push(entry);
      details.set(id, list);
    }
  };

  async function pass(state, engineName, launcher, sizes, only) {
    const browser = await launcher.launch();
    const targets = only.flatMap(name =>
      MAP_VIEWS[name]
        ? MAP_VIEWS[name]
            .filter(view => !(view.needsPlace && ids.place === NO_ID))
            .map(view => ({ screen: name, view }))
        : [{ screen: name, view: null }],
    );
    try {
      for (const size of sizes) {
        const label = `${size[0]}x${size[1]}`;
        const touch = size[0] < 900;
        for (const theme of ['light', 'dark']) {
          const context = await browser.newContext({
            viewport: { width: size[0], height: size[1] },
            colorScheme: theme,
            isMobile: engineName === 'webkit',
            hasTouch: engineName === 'webkit',
            reducedMotion: 'no-preference',
          });
          const page = await context.newPage();
          let problems = [];
          let unknownId = false;
          page.on(
            'console',
            message =>
              message.type() === 'error' &&
              !(unknownId && message.text().startsWith('Failed to load resource')) &&
              problems.push(`console ${message.text().slice(0, 120)}`),
          );
          page.on('pageerror', error => problems.push(`pageerror ${error.message.slice(0, 120)}`));
          page.on('requestfailed', request =>
            problems.push(`failed ${request.url().slice(0, 100)}`),
          );
          page.on(
            'response',
            response =>
              response.status() >= 400 &&
              !(unknownId && response.status() === 404) &&
              problems.push(`http ${response.status()} ${response.url().slice(0, 100)}`),
          );
          await page.addInitScript(value => {
            window.violations = [];
            document.addEventListener('securitypolicyviolation', event => {
              window.violations.push(`${event.violatedDirective} ${event.blockedURI}`);
            });
            try {
              localStorage.setItem('studio-tema', value);
            } catch (error) {
              window.violations.push('no storage');
            }
          }, theme);
          for (const { screen, view } of targets) {
            const hash = view ? view.hash(ids) : ROUTES[screen](ids);
            problems = [];
            unknownId = Boolean(hash && hash.includes(NO_ID));
            const loggedOut = screen === 'login';
            if (!loggedOut)
              await context.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
            else await context.clearCookies();
            await page.goto('about:blank');
            await page.goto(`${server.base}/${hash ?? ''}`, { waitUntil: 'load' });
            const expected = view?.section ?? (screen.startsWith('ny-') ? 'ny-' : screen);
            await page
              .waitForSelector(
                loggedOut
                  ? 'body[data-klar] #login'
                  : `#indhold > section[data-skaerm^="${expected}"]`,
                { timeout: 6000 },
              )
              .catch(() => problems.push(`screen ${screen} did not appear`));
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(450);
            if (view)
              problems.push(...(await openMap(page, view, touch && engineName === 'webkit')));
            const at = (key, texts) =>
              record(
                screen,
                engineName,
                label,
                view ? `${state} ${view.name}` : state,
                theme,
                key,
                texts.length,
                texts,
              );
            const ring = await page.evaluate(() => {
              const el = document.querySelector(':focus-visible');
              if (!el || getComputedStyle(el).outlineStyle === 'none') return [];
              return [`ring at load on ${el.tagName.toLowerCase()}.${el.className || ''}`];
            });
            at('focus', ring);
            await page.evaluate(() => document.activeElement?.blur());
            const found = await page.evaluate(layoutProbe, { touch });
            for (const key of ['side', 'out', 'clip', 'touch', 'field', 'unequal', 'contrast'])
              at(key, found[key]);
            if (touch)
              at(
                'cover',
                await page.evaluate(
                  coverProbe,
                  size[0] > size[1] ? { top: 0, bottom: 21 } : { top: 47, bottom: 34 },
                ),
              );
            if (touch && engineName === 'webkit') at('kbd', await keyboardUpProbe(page, size));
            const violations = await page.evaluate(() => window.violations);
            at('errors', [...problems, ...violations]);
            if (engineName === 'chromium') {
              const keys = await keyboardProbe(page);
              at('focus', keys.focus);
              at('order', keys.order);
              at('sheet', await sheetProbe(page));
            }
            await page.evaluate(() => {
              document.activeElement?.blur();
              window.scrollTo(0, 0);
            });
            if (view)
              await page.evaluate(
                host =>
                  document
                    .querySelector(`${host} .pin-knap`)
                    ?.scrollIntoView({ block: 'center', behavior: 'instant' }),
                view.host,
              );
            const shotKey = view ? `${screen}/${view.name}` : screen;
            if (state === 'filled' || loggedOut) {
              if (label === PHONE_SHEET && engineName === 'webkit')
                shots.set(`${shotKey}|phone|${theme}`, await page.screenshot());
              if (label === DESKTOP_SHEET && engineName === 'chromium')
                shots.set(`${shotKey}|desktop|${theme}`, await page.screenshot());
            }
            if (
              theme === 'light' &&
              state === (loggedOut ? 'empty' : 'filled') &&
              label === (engineName === 'webkit' ? PHONE_SHEET : DESKTOP_SHEET)
            ) {
              const quiet = await browser.newContext({
                viewport: { width: size[0], height: size[1] },
                reducedMotion: 'reduce',
                isMobile: engineName === 'webkit',
                hasTouch: engineName === 'webkit',
              });
              const calm = await quiet.newPage();
              if (!loggedOut)
                await quiet.addCookies([{ name: 'studio', value: server.token, url: server.base }]);
              await calm.goto(`${server.base}/${hash ?? ''}`, { waitUntil: 'load' });
              await calm.waitForTimeout(60);
              if (view) at('errors', await openMap(calm, view, touch && engineName === 'webkit'));
              at('motion', await calm.evaluate(motionProbe));
              await quiet.close();
              if (engineName === 'chromium' && !loggedOut) {
                const fluent = await fluencyProbe(context, page, hash);
                record(screen, engineName, label, state, theme, 'paint', fluent.paint);
                at('shift', fluent.shift > 0 ? [`layout shift ${fluent.shift}`] : []);
                at(
                  'task',
                  Array.from({ length: fluent.task }, (_, n) => `long task ${n + 1}`),
                );
                if (fluent.paint >= 100)
                  details.set(`${screen}|${engineName}|${label}`, [
                    ...(details.get(`${screen}|${engineName}|${label}`) ?? []),
                    `[${state} ${theme}] paint: ${fluent.paint} ms at 4x slowdown`,
                  ]);
              }
            }
          }
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  }

  try {
    await pass('empty', 'webkit', webkit, PHONES, screens);
    await pass('empty', 'chromium', chromium, [...DESKTOPS, [390, 844]], screens);
    const seeded = seed(server);
    const filledScreens = screens.filter(name => name !== 'login');
    if (seeded) notes.push(`filled state skipped: ${seeded}`);
    else if (filledScreens.length) {
      ids = await findIds(server);
      if (ids.longest)
        notes.push(
          `longest place name in the data: "${ids.longest}" (${ids.longest.length} characters)`,
        );
      await pass('filled', 'webkit', webkit, PHONES, filledScreens);
      await pass('filled', 'chromium', chromium, [...DESKTOPS, [390, 844]], filledScreens);
    }
  } finally {
    server.stop();
  }

  let clean = 0;
  let dirty = 0;
  const order = [...lines.values()].sort(
    (a, b) => screens.indexOf(a.screen) - screens.indexOf(b.screen),
  );
  for (const row of order) {
    const cells = COLUMNS.map(key => `${key} ${row[key] === undefined ? '-' : row[key]}`);
    const paint = row.paint === undefined ? '' : ` paint ${row.paint}ms`;
    const bad = COLUMNS.some(key => row[key] > 0) || row.paint >= 100;
    if (bad) dirty += 1;
    else clean += 1;
    console.log(
      `${bad ? 'FAIL' : 'ok  '} ${row.screen} ${row.engine} ${row.size}: ${cells.join(' ')}${paint}`,
    );
    for (const text of (details.get(`${row.screen}|${row.engine}|${row.size}`) ?? []).slice(0, 8))
      console.log(`      ${text}`);
  }
  for (const note of notes) console.log(`note: ${note}`);
  await writeSheets(shots);
  console.log(`ok ${clean}, fail ${dirty}`);
  process.exit(dirty === 0 ? 0 : 1);
}

async function writeSheets(shots) {
  fs.mkdirSync(sheetFolder, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    for (const screen of screens) {
      const cells = [
        ['phone', 'light'],
        ['phone', 'dark'],
        ['desktop', 'light'],
        ['desktop', 'dark'],
      ];
      const groups = MAP_VIEWS[screen]
        ? MAP_VIEWS[screen].map(view => `${screen}/${view.name}`)
        : [screen];
      const rows = groups.map(group =>
        cells
          .map(([kind, theme]) => ({ kind, theme, data: shots.get(`${group}|${kind}|${theme}`) }))
          .filter(cell => cell.data)
          .map(
            cell =>
              `<figure style="margin:0;font:600 14px sans-serif;color:#fff"><div style="margin-bottom:6px">${group} ${cell.kind} ${cell.theme}</div><img style="display:block;width:${cell.kind === 'phone' ? 292 : 1080}px" src="data:image/png;base64,${cell.data.toString('base64')}"></figure>`,
          )
          .join(''),
      );
      if (!rows.some(Boolean)) continue;
      const markup =
        groups.length > 1
          ? rows
              .map(row => `<div style="display:flex;gap:24px;align-items:flex-start">${row}</div>`)
              .join('')
          : rows[0];
      const direction = groups.length > 1 ? 'flex-direction:column;' : '';
      await page.setContent(
        `<body style="margin:0;padding:24px;background:#555;display:flex;${direction}gap:24px;align-items:flex-start">${markup}</body>`,
      );
      await page.waitForLoadState('load');
      await page.screenshot({ path: path.join(sheetFolder, `${screen}.png`), fullPage: true });
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.log(`audit failed: ${error.message}`);
  console.log('ok 0, fail 1');
  process.exit(1);
});
