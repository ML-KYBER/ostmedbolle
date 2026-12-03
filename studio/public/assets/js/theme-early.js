(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('studio-tema');
  } catch (error) {
    saved = null;
  }
  var dark;
  if (saved === 'dark' || saved === 'nat') dark = true;
  else if (saved === 'light' || saved === 'dag') dark = false;
  else dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
})();
