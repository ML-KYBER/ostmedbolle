const RUN = 4;
const AFTER_CLICK_MS = 450;
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'];

const isShortcut = ({ key, altKey, ctrlKey, metaKey }) =>
  altKey || ctrlKey || metaKey || MODIFIERS.includes(key);

const keep = event => {
  event.preventDefault();
  event.stopPropagation();
};

/** A key, a tap or a scroll makes him run, and the next key or tap puts him there at once. */
export const hurryOnInput = async walk => {
  let running = false;
  let tapped = false;
  const run = () => {
    if (!running) walk.hurry(RUN);
    running = true;
  };
  const press = event => {
    if (event.type === 'keydown' && isShortcut(event)) return;
    keep(event);
    if (event.repeat) return;
    if (!running) return run();
    tapped = event.type === 'pointerdown';
    walk.finish();
  };
  const scroll = event => {
    keep(event);
    run();
  };
  const listeners = { keydown: press, pointerdown: press, wheel: scroll, click: keep };
  const options = { capture: true, passive: false };
  for (const [name, listener] of Object.entries(listeners))
    addEventListener(name, listener, options);
  try {
    await walk.arrived;
  } finally {
    const { click, ...rest } = listeners;
    for (const [name, listener] of Object.entries(rest))
      removeEventListener(name, listener, options);
    // The tap that ended the walk is still to be a click, on whatever stands there now.
    setTimeout(() => removeEventListener('click', click, options), tapped ? AFTER_CLICK_MS : 0);
  }
};
