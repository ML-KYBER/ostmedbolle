(function () {
  var query = new URLSearchParams(location.search);
  var handed = query.get('tema');
  if (handed !== 'dark' && handed !== 'light') handed = null;
  var saved = handed;
  try {
    if (handed) localStorage.setItem('studio-tema', handed);
    saved = localStorage.getItem('studio-tema');
  } catch (error) {
    saved = handed;
  }
  var dark;
  if (saved === 'dark' || saved === 'nat') dark = true;
  else if (saved === 'light' || saved === 'dag') dark = false;
  else dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
  if (query.has('tema')) {
    query.delete('tema');
    var rest = query.toString();
    history.replaceState(
      history.state,
      '',
      location.pathname + (rest ? '?' + rest : '') + location.hash,
    );
  }
})();
