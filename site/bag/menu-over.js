export const keepMenuOverDialogue = () => {
  const button = document.querySelector('.sm-knap');
  if (!button) return;
  let open = false;
  document.addEventListener(
    'keydown',
    () => {
      open = button.getAttribute('aria-expanded') === 'true';
    },
    true,
  );
  document.addEventListener('keydown', event => {
    if (open) event.stopImmediatePropagation();
  });
};
