const button = document.getElementById('fremvis-knap');
const note = document.getElementById('ind-besked');
const FAILED = 'Fremvisningen kunne ikke hentes. Genindlæs siden og prøv igen.';
const loaded = new WeakSet();
let busy = false;
let tries = 0;

function loadSheet(link) {
  if (loaded.has(link)) return Promise.resolve();
  let style = link;
  if (!style.hasAttribute('disabled')) {
    tries += 1;
    const fresh = style.cloneNode();
    fresh.href = `${style.href.split('?')[0]}?igen=${tries}`;
    fresh.setAttribute('disabled', '');
    style.replaceWith(fresh);
    style = fresh;
  }
  return new Promise((resolve, reject) => {
    const done = () => {
      loaded.add(style);
      resolve();
    };
    style.addEventListener('load', done, { once: true });
    style.addEventListener('error', reject, { once: true });
    style.removeAttribute('disabled');
    if (style.sheet) done();
  });
}

const loadStyle = () =>
  Promise.all([...document.querySelectorAll('link[data-fremvis]')].map(loadSheet));

button?.addEventListener('click', async event => {
  if (busy) return;
  busy = true;
  button.setAttribute('aria-busy', 'true');
  if (note.textContent === FAILED) note.textContent = '';
  try {
    const [module] = await Promise.all([import('./showcase.js'), loadStyle()]);
    await module.openShowcase({ opener: button, byKeyboard: event.detail === 0 });
  } catch {
    note.textContent = FAILED;
  } finally {
    busy = false;
    button.removeAttribute('aria-busy');
  }
});
