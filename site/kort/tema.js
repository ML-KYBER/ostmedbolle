const themeMeta = document.querySelector('meta[name="theme-color"]');
const lightColor = themeMeta ? themeMeta.content : '';

function followTheme() {
  let dark = false;
  try {
    dark = localStorage.getItem('bmo-mode') === 'dark';
  } catch (e) {}
  document.documentElement.classList.toggle('dark', dark);
  if (themeMeta) themeMeta.content = dark ? '#141B2F' : lightColor;
}

followTheme();
if (location.pathname.indexOf('/kort') !== 0) {
  addEventListener('storage', function (e) {
    if (e.key === 'bmo-mode' || e.key === null) followTheme();
  });
  addEventListener('pageshow', function (e) {
    if (e.persisted) followTheme();
  });
} else {
  setTimeout(function () {
    document.documentElement.classList.add('venter');
  }, 1200);
  addEventListener('error', offerRetry, true);
  addEventListener('unhandledrejection', offerRetry);
}

function offerRetry(e) {
  const line = document.querySelector('.tal');
  const isScript = e.target === window || e.target.tagName === 'SCRIPT';
  if (!isScript || line.textContent !== 'Bager boller') return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ryd';
  button.textContent = 'Prøv igen';
  button.addEventListener('click', function () {
    location.reload();
  });
  line.replaceChildren('Kunne ikke hentes. ', button);
  document.documentElement.classList.add('venter');
}

addEventListener('pagereveal', function (e) {
  if (!e.viewTransition) return;
  const act = window.navigation && navigation.activation;
  const entry = performance.getEntriesByType('navigation')[0];
  const back =
    act && act.entry && act.from
      ? act.navigationType === 'traverse' && act.entry.index < act.from.index
      : !!entry && entry.type === 'back_forward';
  if (!back) return;
  if (location.pathname.indexOf('/kort') !== 0) {
    e.viewTransition.types.add('tilbage');
    return;
  }
  let left = 0;
  try {
    left = Number(sessionStorage.getItem('bmo-historie')) || 0;
  } catch (err) {}
  if (Date.now() - left <= 15000) e.viewTransition.types.add('ark');
});
