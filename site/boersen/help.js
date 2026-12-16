export function setupHelp(button, dialog) {
  let keyboard = false;
  dialog.tabIndex = -1;
  button.addEventListener('click', event => {
    keyboard = event.detail === 0;
    if (!keyboard) button.blur();
    dialog.showModal();
    if (!keyboard) dialog.focus();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Tab') keyboard = true;
  });
  dialog.addEventListener('close', () => {
    if (keyboard) button.focus();
  });
  dialog.querySelector('.hjaelp-luk').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
}
