// Runs inside the page, so everything it needs lives in it.
const probe = root => {
  const wide = [];
  const hidden = [];
  const small = [];
  const cut = [];
  const base = document.querySelector(root) ?? document.body;
  const name = node =>
    `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${[...node.classList].map(c => `.${c}`).join('')} "${(node.textContent || node.getAttribute('aria-label') || '').trim().slice(0, 24)}"`;
  const unseen = (node, style) =>
    node.hidden ||
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    Number(style.opacity) < 0.05 ||
    node.classList.contains('usynlig');
  const shown = node => {
    for (let at = node; at; at = at.parentElement)
      if (unseen(at, getComputedStyle(at))) return false;
    const box = node.getBoundingClientRect();
    return box.width > 1 && box.height > 1;
  };
  const scrolls = node => {
    const style = getComputedStyle(node);
    const down = /auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
    const across = /auto|scroll/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1;
    return down || across;
  };
  const scroller = node => {
    for (let at = node.parentElement; at && at !== document.body; at = at.parentElement)
      if (scrolls(at)) return at;
    return null;
  };
  const clipsItsText = node => {
    const style = getComputedStyle(node);
    const clips = /hidden|clip/.test(style.overflow + style.overflowX + style.overflowY);
    return (
      clips &&
      (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 2)
    );
  };
  const spillsOverItsFrame = (node, box) => {
    if (scroller(node)) return false;
    for (let at = node.parentElement; at && at !== document.body; at = at.parentElement) {
      if (!/hidden|clip/.test(getComputedStyle(at).overflow)) continue;
      const frame = at.getBoundingClientRect();
      return box.bottom > frame.bottom + 2 || box.right > frame.right + 2;
    }
    return false;
  };
  const tooSmall = box => Math.min(box.width, box.height) < 43.5;
  const reachable = (node, box) => {
    if (box.top < -1 || box.bottom > innerHeight + 1) {
      hidden.push(`${name(node)} outside ${Math.round(box.top)}..${Math.round(box.bottom)}`);
      return;
    }
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (hit && hit !== node && !node.contains(hit) && !hit.contains(node))
      hidden.push(`${name(node)} under ${name(hit.closest('button, [id], [class]') ?? hit)}`);
  };
  const look = node => {
    const box = node.getBoundingClientRect();
    const own = [...node.childNodes].some(
      child => child.nodeType === 3 && child.textContent.trim(),
    );
    const button = node.matches('button, a[href], input, select');
    if ((own || button) && !scroller(node) && (box.left < -1 || box.right > innerWidth + 1))
      wide.push(`${name(node)} ${Math.round(box.left)}..${Math.round(box.right)}`);
    if (own && clipsItsText(node)) cut.push(name(node));
    if (own && spillsOverItsFrame(node, box)) cut.push(name(node));
    if (!button) return;
    if (tooSmall(box) && getComputedStyle(node).display !== 'inline')
      small.push(`${name(node)} ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (!scroller(node)) reachable(node, box);
  };
  const inQuay = node => node.closest('.kaj-verden, .kaj-stop, .filmen, .flagene');
  if (document.documentElement.scrollWidth > innerWidth + 1)
    wide.push(`page is ${document.documentElement.scrollWidth} wide`);
  for (const node of base.querySelectorAll('*'))
    if (!node.closest('svg, footer, .sm-panel') && !inQuay(node) && shown(node)) look(node);
  if (base.matches('body'))
    for (const node of document.querySelectorAll('.kaj-stop button'))
      if (shown(node) && tooSmall(node.getBoundingClientRect())) small.push(name(node));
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

export { probe, sunButton };
