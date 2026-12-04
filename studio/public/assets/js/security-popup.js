const wide = matchMedia('(min-width: 900px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function setupSecurityPopup() {
  const panel = document.getElementById('vaern');
  const opener = document.getElementById('vaern-knap');
  if (!panel || !opener) return;
  let timer = 0;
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
    if (!wide.matches) return;
    panel.show();
    if (panel.contains(document.activeElement)) document.activeElement.blur();
  };
  const close = () => {
    if (!panel.matches(':modal') || panel.classList.contains('lukker')) return;
    if (calm.matches) {
      panel.close();
      return;
    }
    aim();
    panel.classList.add('lukker');
    timer = setTimeout(() => {
      panel.classList.remove('lukker');
      panel.close();
    }, 520);
  };
  opener.addEventListener('click', () => {
    if (panel.open) return;
    aim();
    panel.showModal();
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
