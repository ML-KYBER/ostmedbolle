const probe = root => {
  const wide = [],
    hidden = [],
    small = [],
    cut = [],
    base = document.querySelector(root) ?? document.body;
  const name = node =>
    `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${[...node.classList].map(c => `.${c}`).join('')} "${(node.textContent || node.getAttribute('aria-label') || '').trim().slice(0, 24)}"`;
  const shown = node => {
    for (let at = node; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (at.hidden || style.display === 'none' || style.visibility === 'hidden') return false;
      if (Number(style.opacity) < 0.05 || at.classList.contains('usynlig')) return false;
    }
    const box = node.getBoundingClientRect();
    return box.width > 1 && box.height > 1;
  };
  const scroller = node => {
    for (let at = node.parentElement; at && at !== document.body; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (/auto|scroll/.test(style.overflowY) && at.scrollHeight > at.clientHeight + 1) return at;
      if (/auto|scroll/.test(style.overflowX) && at.scrollWidth > at.clientWidth + 1) return at;
    }
    return null;
  };
  const inQuay = node => node.closest('.kaj-verden, .kaj-stop, .filmen, .flagene');
  if (document.documentElement.scrollWidth > innerWidth + 1)
    wide.push(`page is ${document.documentElement.scrollWidth} wide`);
  for (const node of base.querySelectorAll('*')) {
    if (node.closest('svg, footer, .sm-panel') || inQuay(node) || !shown(node)) continue;
    const box = node.getBoundingClientRect(),
      own = [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim()),
      button = node.matches('button, a[href], input, select');
    if ((own || button) && !scroller(node) && (box.left < -1 || box.right > innerWidth + 1))
      wide.push(`${name(node)} ${Math.round(box.left)}..${Math.round(box.right)}`);
    if (own) {
      const style = getComputedStyle(node);
      const clips = /hidden|clip/.test(style.overflow + style.overflowX + style.overflowY);
      if (
        clips &&
        (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 2)
      )
        cut.push(name(node));
      for (let at = node.parentElement; at && at !== document.body; at = at.parentElement) {
        const outer = getComputedStyle(at);
        if (!/hidden|clip/.test(outer.overflow) || scroller(node)) continue;
        const frame = at.getBoundingClientRect();
        if (box.bottom > frame.bottom + 2 || box.right > frame.right + 2) cut.push(name(node));
        break;
      }
    }
    if (!button) continue;
    if (Math.min(box.width, box.height) < 43.5 && getComputedStyle(node).display !== 'inline')
      small.push(`${name(node)} ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (scroller(node)) continue;
    if (box.top < -1 || box.bottom > innerHeight + 1) {
      hidden.push(`${name(node)} outside ${Math.round(box.top)}..${Math.round(box.bottom)}`);
      continue;
    }
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (hit && hit !== node && !node.contains(hit) && !hit.contains(node))
      hidden.push(`${name(node)} under ${name(hit.closest('button, [id], [class]') ?? hit)}`);
  }
  if (!base.matches('body')) return { wide, hidden, small, cut: [...new Set(cut)] };
  for (const node of document.querySelectorAll('.kaj-stop button')) {
    if (!shown(node)) continue;
    const box = node.getBoundingClientRect();
    if (Math.min(box.width, box.height) < 43.5) small.push(name(node));
  }
  return { wide, hidden, small, cut: [...new Set(cut)] };
};

const sunButton = () => {
  const button = document.querySelector('.kaj-himmellys');
  if (!button) return '';
  const box = button.getBoundingClientRect();
  if (box.right <= 0 || box.left >= innerWidth || box.bottom <= 0 || box.top >= innerHeight)
    return '';
  const where = `x ${Math.round(box.left)}..${Math.round(box.right)} of ${innerWidth}, y ${Math.round(box.top)}`;
  if (box.left < -1 || box.right > innerWidth + 1 || box.top < -1) return `cut off, ${where}`;
  const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
  return hit === button || button.contains(hit) ? '' : `covered by ${hit?.closest('[id]')?.id}`;
};

module.exports = { probe, sunButton };
