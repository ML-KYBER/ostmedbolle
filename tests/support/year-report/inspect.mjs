/**
 * Installed in the page, because the page's own policy forbids added scripts.
 * `window.__inspectSlide` measures the slide on show: every text's size and contrast, and what
 * it touches.
 */
export const installGeometry = () => {
  const parts = {};
  window.__inspectorParts = parts;

  parts.unpose = slide => {
    const off = [...slide.querySelectorAll('*')].filter(
      e => !(e instanceof SVGElement) && getComputedStyle(e).transform !== 'none',
    );
    const chains = new Map();
    for (const e of off) {
      const cs = getComputedStyle(e);
      chains.set(e, {
        m: new DOMMatrix(cs.transform),
        o: cs.transformOrigin.split(' ').map(parseFloat),
      });
      e.style.setProperty('transition', 'none', 'important');
      e.style.setProperty('animation', 'none', 'important');
      e.style.setProperty('transform', 'none', 'important');
    }
    for (const [e, c] of chains) {
      const r = e.getBoundingClientRect();
      c.x = r.left + c.o[0];
      c.y = r.top + c.o[1];
    }
    const place = (e, pts) => {
      for (let a = e; a && a !== slide; a = a.parentElement) {
        const c = chains.get(a);
        if (!c) continue;
        pts = pts.map(([x, y]) => {
          const p = c.m.transformPoint(new DOMPoint(x - c.x, y - c.y));
          return [p.x + c.x, p.y + c.y];
        });
      }
      return pts;
    };
    const quad = (e, l, t, r, b) =>
      place(e, [
        [l, t],
        [r, t],
        [r, b],
        [l, b],
      ]);
    const restore = () => {
      for (const e of off) {
        e.style.removeProperty('transform');
        void e.offsetWidth;
        e.style.removeProperty('transition');
        e.style.removeProperty('animation');
      }
    };
    return { quad, restore };
  };
};

export const installColour = () => {
  const lum = c => {
    const f = c.map(v => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const rgb = s =>
    s
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(Number);
  window.__inspectorParts.colour = { lum, rgb };
};

export const installTexts = () => {
  const canvas = document.createElement('canvas').getContext('2d');

  const behind = (slide, e, lineBoxes) => {
    const { colour } = window.__inspectorParts;
    let op = 1;
    let hidden = false;
    let bg = null;
    for (let a = e; a && a !== slide.parentElement; a = a.parentElement) {
      const s = getComputedStyle(a);
      op *= +s.opacity;
      if (s.visibility === 'hidden' || s.display === 'none') hidden = true;
      const box = a.getBoundingClientRect();
      const inside = lineBoxes.every(
        r =>
          r.left >= box.left - 1 &&
          r.right <= box.right + 1 &&
          r.top >= box.top - 1 &&
          r.bottom <= box.bottom + 1,
      );
      if (!bg && inside && !(a instanceof SVGElement)) {
        const v = colour.rgb(s.backgroundColor.replace(/^rgb\(/, 'rgba(').replace(/\)$/, ', 1)'));
        const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(s.backgroundColor);
        if (!alpha || +alpha[1] > 0.5) bg = v;
      }
    }
    return { op, hidden, bg };
  };

  const inkOf = (e, text, lineBoxes, quad) => {
    const cs = getComputedStyle(e);
    canvas.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize)}px ${cs.fontFamily}`;
    const m = canvas.measureText(text);
    const fa = m.fontBoundingBoxAscent;
    const fd = m.fontBoundingBoxDescent;
    const lines = lineBoxes.map(r => {
      const k = r.height / (fa + fd);
      const base = r.top + fa * k;
      return quad(
        e,
        r.left,
        base - m.actualBoundingBoxAscent * k,
        r.right,
        base + m.actualBoundingBoxDescent * k,
      );
    });
    return lines;
  };

  window.__inspectorParts.texts = (slide, quad) => {
    const { colour } = window.__inspectorParts;
    const storyBg = colour.rgb(getComputedStyle(document.getElementById('story')).backgroundColor);
    const texts = [];
    const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      const text = n.textContent.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const e = n.parentElement;
      const cs = getComputedStyle(e);
      const range = document.createRange();
      range.selectNodeContents(n);
      const lineBoxes = [...range.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5);
      const { op, hidden, bg: own } = behind(slide, e, lineBoxes);
      const bg = own || storyBg;
      const svg = e instanceof SVGElement;
      const fg = colour.rgb(svg ? cs.fill : cs.color).map((v, i) => v * op + bg[i] * (1 - op));
      const [hi, lo] = [colour.lum(fg), colour.lum(bg)].sort((a, b) => b - a);
      const scale = svg ? Math.hypot(e.getScreenCTM().a, e.getScreenCTM().b) : 1;
      const px = parseFloat(cs.fontSize) * scale;
      const lines = inkOf(e, text, lineBoxes, quad);
      if (!lines.length || hidden || op < 0.05) {
        texts.push({ text, hidden: true, el: e });
        continue;
      }
      const running =
        (e.closest('.note') && !/^Med lyd/.test(text)) ||
        e.closest('.tekst') ||
        (e.matches('.vindere span') && n.parentElement === e);
      texts.push({
        text,
        el: e,
        px: +px.toFixed(1),
        op: +op.toFixed(2),
        ratio: +((hi + 0.05) / (lo + 0.05)).toFixed(2),
        kind: running ? 'tekst' : 'etiket',
        lines,
      });
    }
    return texts;
  };
};

export const installMarks = () => {
  window.__inspectorParts.marks = (slide, story, quad) => {
    const marks = [];
    const addMark = (e, kind, grow = 0) => {
      const r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || getComputedStyle(e).visibility === 'hidden') return;
      if (e.closest('svg') && e.tagName !== 'svg') {
        marks.push({
          el: e,
          kind,
          q: [
            [r.left - grow, r.top - grow],
            [r.right + grow, r.top - grow],
            [r.right + grow, r.bottom + grow],
            [r.left - grow, r.bottom + grow],
          ],
        });
        return;
      }
      marks.push({ el: e, kind, q: quad(e, r.left, r.top, r.right, r.bottom) });
    };
    slide
      .querySelectorAll('.uge i, .aar i, .podie span, .planke, .fod')
      .forEach(e => addMark(e, 'graf'));
    slide.querySelectorAll('.bue circle').forEach(e => addMark(e, 'graf', 1));
    slide.querySelectorAll('.bue .linje').forEach(e => addMark(e, 'linje', 1.5));
    slide
      .querySelectorAll(
        '.planke img, .vindere img, .krone, .skive, .trist, .kort-op header img, .knap, .start-knap',
      )
      .forEach(e => addMark(e, 'ting'));
    const lift = (story.height * 4) / 100;
    slide.querySelectorAll('.pynt').forEach(e => {
      const r = e.getBoundingClientRect();
      const g = r.width * 0.05;
      marks.push({
        el: e,
        kind: 'pynt',
        q: [
          [r.left - g, r.top - lift - g],
          [r.right + g, r.top - lift - g],
          [r.right + g, r.bottom + g],
          [r.left - g, r.bottom + g],
        ],
      });
    });
    return marks;
  };
};

export const installVerdict = () => {
  const gap = (a, b) => {
    let best = -Infinity;
    for (const poly of [a, b])
      for (let i = 0; i < 4; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[(i + 1) % 4];
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const nx = -(y2 - y1) / len;
        const ny = (x2 - x1) / len;
        const pa = a.map(([x, y]) => x * nx + y * ny);
        const pb = b.map(([x, y]) => x * nx + y * ny);
        const g = Math.max(Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
        best = Math.max(best, g);
      }
    return best;
  };
  const touching = (problems, shown) => {
    for (let i = 0; i < shown.length; i++)
      for (let j = i + 1; j < shown.length; j++) {
        const a = shown[i];
        const b = shown[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const g = Math.min(...a.lines.flatMap(la => b.lines.map(lb => -gap(la, lb))));
        if (g > 2) problems.push(`overlap ${g.toFixed(1)}: ${a.text} x ${b.text}`);
      }
  };

  window.__inspectorParts.problems = ({ texts, marks, chrome, story }) => {
    const frame = story.width;
    const shown = texts.filter(t => !t.hidden);
    const problems = [];
    for (const t of shown) {
      const big = frame >= 360;
      const [small, large] = t.kind === 'tekst' ? [14, 15] : [12, 12.5];
      const floor = big ? large : small;
      if (t.px < floor - 0.05) problems.push(`size ${t.px} < ${floor}: ${t.text}`);
      if (t.ratio < (t.px >= 24 ? 3 : 4.5)) problems.push(`contrast ${t.ratio}: ${t.text}`);
      const edge = Math.min(
        ...t.lines
          .flat()
          .map(([x, y]) =>
            Math.min(x - story.left, story.right - x, y - story.top, story.bottom - y),
          ),
      );
      if (edge < frame * 0.03) problems.push(`edge ${edge.toFixed(1)}: ${t.text}`);
      for (const c of chrome)
        for (const l of t.lines) if (gap(l, c) < 0) problems.push(`chrome: ${t.text}`);
      for (const mk of marks) {
        if (mk.el.contains(t.el)) continue;
        const need = mk.kind === 'graf' && t.kind === 'etiket' ? -t.px * 0.25 : 2;
        const g = Math.min(...t.lines.map(l => -gap(l, mk.q)));
        if (g > need)
          problems.push(
            `mark ${mk.kind} ${String(mk.el.className.baseVal ?? mk.el.className) || mk.el.tagName} by ${g.toFixed(1)}: ${t.text}`,
          );
      }
    }
    touching(problems, shown);
    return { shown, problems };
  };
};

export const installReport = () => {
  window.__inspectSlide = () => {
    const parts = window.__inspectorParts;
    const slide = document.querySelector('.slide.aktiv');
    const story = document.getElementById('story').getBoundingClientRect();
    const posed = parts.unpose(slide);
    const texts = parts.texts(slide, posed.quad);
    const marks = parts.marks(slide, story, posed.quad);
    posed.restore();
    const chrome = [...document.querySelectorAll('.knapper .ikon, .bars, .pil')]
      .map(e => e.getBoundingClientRect())
      .filter(r => r.width > 4)
      .map(r => [
        [r.left, r.top],
        [r.right, r.top],
        [r.right, r.bottom],
        [r.left, r.bottom],
      ]);
    const { shown, problems } = parts.problems({ texts, marks, chrome, story });
    return {
      name: slide.getAttribute('aria-label'),
      frame: story.width,
      texts: texts.map(t => t.text),
      hidden: texts.filter(t => t.hidden).map(t => t.text),
      min: shown.reduce((m, t) => Math.min(m, t.px), 99),
      low: shown.reduce((m, t) => Math.min(m, t.ratio), 99),
      problems,
    };
  };
};
