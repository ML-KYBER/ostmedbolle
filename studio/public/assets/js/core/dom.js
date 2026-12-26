const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'use', 'path', 'circle', 'rect', 'g', 'line', 'text', 'defs']);
const PROPERTIES = new Set([
  'value',
  'checked',
  'disabled',
  'hidden',
  'selected',
  'indeterminate',
  'readOnly',
  'required',
  'multiple',
  'tabIndex',
  'id',
]);
const WORKER_PATH = '/assets/map/maplibre-gl-worker.mjs';
const PART = /([#.])([\w-]+)|\[([\w:-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;

const policy = window.trustedTypes?.createPolicy('studio', {
  createScriptURL(value) {
    const url = new URL(value, location.href);
    if (url.origin !== location.origin || url.pathname !== WORKER_PATH) {
      throw new TypeError('blokeret');
    }
    return url.href;
  },
});

export function scriptUrl(path) {
  return policy ? policy.createScriptURL(path) : path;
}

function plain(value) {
  return (
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
  );
}

function addClasses(element, value) {
  for (const name of String(value).split(/\s+/)) if (name) element.classList.add(name);
}

function setStyle(element, value) {
  for (const [name, part] of Object.entries(value)) element.style.setProperty(name, String(part));
}

function setData(element, value) {
  for (const [name, part] of Object.entries(value)) element.dataset[name] = String(part);
}

function setAttribute(element, key, value) {
  if (key.startsWith('aria-') && typeof value === 'boolean') {
    element.setAttribute(key, String(value));
  } else if (value === true) {
    element.setAttribute(key, '');
  } else if (value !== false) {
    element.setAttribute(key, String(value));
  }
}

function setProp(element, key, value) {
  if (value === null || value === undefined) return;
  if (key === 'class' || key === 'className') addClasses(element, value);
  else if (key === 'style' && plain(value)) setStyle(element, value);
  else if (key === 'dataset' && plain(value)) setData(element, value);
  else if (key.startsWith('on') && typeof value === 'function') {
    element.addEventListener(key.slice(2).toLowerCase(), value);
  } else if (PROPERTIES.has(key) && !(element instanceof SVGElement)) element[key] = value;
  else setAttribute(element, key, value);
}

function addChildren(element, children) {
  for (const child of children) {
    if (child === null || child === undefined || typeof child === 'boolean') continue;
    if (Array.isArray(child)) addChildren(element, child);
    else if (child instanceof Node) element.append(child);
    else element.append(document.createTextNode(String(child)));
  }
}

export function h(selector, props, ...children) {
  const head = /^[a-z][a-z0-9]*/i.exec(selector);
  const tag = head ? head[0].toLowerCase() : 'div';
  const rest = head ? selector.slice(head[0].length) : selector;
  const element = SVG_TAGS.has(tag)
    ? document.createElementNS(SVG_NS, tag)
    : document.createElement(tag);
  for (const match of rest.matchAll(PART)) {
    if (match[1] === '#') element.id = match[2];
    else if (match[1] === '.') element.classList.add(match[2]);
    else setProp(element, match[3], match[4] ?? match[5] ?? match[6] ?? true);
  }
  if (plain(props)) {
    for (const [key, value] of Object.entries(props)) setProp(element, key, value);
  } else {
    children.unshift(props);
  }
  addChildren(element, children);
  return element;
}

export function icon(name, size) {
  return h(
    `svg.ik${size ? `.${size}` : ''}`,
    { 'aria-hidden': 'true' },
    h('use', { href: `#i-${name}` }),
  );
}

export function byId(id) {
  return document.getElementById(id);
}

export function clear(node) {
  node.replaceChildren();
  return node;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function leave(node, look) {
  if (calm.matches || !node?.isConnected) return;
  const ghost = node.cloneNode(true);
  for (const part of [ghost, ...ghost.querySelectorAll('[id]')]) part.removeAttribute('id');
  for (const name of ['role', 'aria-live', 'aria-modal', 'aria-labelledby'])
    ghost.removeAttribute(name);
  if (look) ghost.className = look;
  ghost.classList.add('vaek');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  const drop = () => ghost.remove();
  ghost.addEventListener('animationend', event => event.target === ghost && drop());
  setTimeout(drop, 700);
  node.after(ghost);
}

export function trapKeys(sheet, close) {
  return event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(false);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      const items = [...sheet.querySelectorAll('button:not([disabled])')];
      const index = items.indexOf(document.activeElement);
      const step = event.shiftKey ? -1 : 1;
      items[(index + step + items.length) % items.length]?.focus();
    }
  };
}
