const wide = matchMedia('(min-width: 900px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function setupSecurityPopup() {
  const panel = document.getElementById('vaern');
  const opener = document.getElementById('vaern-knap');
  if (!panel || !opener) return;
  let timer = 0;
  let byKeyboard = false;
  panel.querySelectorAll('.lag > div').forEach((row, index) => {
    row.style.setProperty('--n', String(index));
  });
  const aim = () => {
    const box = opener.getBoundingClientRect();
    panel.style.setProperty('--fx', `${Math.round(box.left + box.width / 2 - innerWidth / 2)}px`);
    panel.style.setProperty('--fy', `${Math.round(box.top + box.height / 2 - innerHeight / 2)}px`);
  };
  const settle = () => {
    clearTimeout(timer);
    panel.classList.remove('lukker');
    if (panel.open) panel.close();
    panel.removeAttribute('role');
    if (!wide.matches) return;
    panel.setAttribute('role', 'region');
    panel.show();
    if (panel.contains(document.activeElement)) document.activeElement.blur();
  };
  const finish = () => {
    panel.classList.remove('lukker');
    panel.close();
    if (!byKeyboard && document.activeElement === opener) opener.blur();
  };
  const close = () => {
    if (!panel.matches(':modal') || panel.classList.contains('lukker')) return;
    if (calm.matches) return finish();
    aim();
    panel.classList.add('lukker');
    timer = setTimeout(finish, 520);
  };
  opener.addEventListener('click', event => {
    if (panel.open) return;
    byKeyboard = event.detail === 0;
    aim();
    panel.showModal();
    if (!byKeyboard) panel.focus();
  });
  panel.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  panel.addEventListener('click', event => {
    if (event.target === panel || event.target.closest('.shut')) close();
  });
  wide.addEventListener('change', settle);
  settle();
}
