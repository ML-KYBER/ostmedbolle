const KEEP_KEYS = ['Escape', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'];

export const openedByKeyboard = element =>
  element instanceof Element && element.matches(':focus-visible');

export function giveFocus(target, byKeyboard) {
  target.focus({ preventScroll: true, focusVisible: Boolean(byKeyboard) });
  if (byKeyboard) return;
  target.classList.add('stille');
  const release = () => {
    target.classList.remove('stille');
    target.removeEventListener('blur', release);
    removeEventListener('keydown', onKey, true);
  };
  const onKey = event => {
    if (!KEEP_KEYS.includes(event.key)) release();
  };
  target.addEventListener('blur', release);
  addEventListener('keydown', onKey, true);
}
