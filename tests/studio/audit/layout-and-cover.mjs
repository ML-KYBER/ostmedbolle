export function layoutProbe(options) {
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

  const all = [...document.body.querySelectorAll('*')].filter(el => !ignored(el) && shown(el));

  const overflowAndClipping = () => {
    const sideways = html.scrollWidth - vw;
    if (sideways > 0) found.side.push(`sideways scroll ${sideways}px`);

    for (const el of all) {
      const rect = el.getBoundingClientRect();
      if ((rect.right > vw + 1 || rect.left < -1) && !scrolls(el))
        found.out.push(`${label(el)} ${Math.round(rect.left)}..${Math.round(rect.right)}`);
      const style = getComputedStyle(el);
      if (style.display === 'inline') continue;
      const ownText = [...el.childNodes].some(
        node => node.nodeType === 3 && node.textContent.trim(),
      );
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
      if (
        widget &&
        !clamped &&
        style.overflowY === 'hidden' &&
        el.scrollHeight > el.clientHeight + 1
      )
        found.clip.push(`${label(el)} tall ${el.scrollHeight}>${el.clientHeight}`);
    }
  };

  const touchTargets = () => {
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
  };

  const unevenRows = () => {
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
  };

  const contrast = () => {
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
      const ownText = [...el.childNodes].some(
        node => node.nodeType === 3 && node.textContent.trim(),
      );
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
  };

  overflowAndClipping();
  touchTargets();
  unevenRows();
  contrast();
  return found;
}

export function coverProbe(options) {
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

export function motionProbe() {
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
