(function () {
  var OTHER = 'https://studio.ostmedbolle.dk';
  var html = document.documentElement;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var left = null;
  try {
    left = sessionStorage.getItem('ost-ud');
    sessionStorage.removeItem('ost-ud');
  } catch (error) {
    left = null;
  }
  var query = new URLSearchParams(location.search);
  var entry = performance.getEntriesByType('navigation')[0];
  if (query.get('fra') === 'ost') {
    query.delete('fra');
    var rest = query.toString();
    history.replaceState(
      history.state,
      '',
      location.pathname + (rest ? '?' + rest : '') + location.hash,
    );
    if (!calm.matches) html.classList.add('ost-ind');
  } else if (left && entry && entry.type === 'back_forward' && !calm.matches) {
    html.classList.add('ost-ind');
  }
  html.addEventListener('animationend', function (event) {
    if (event.animationName.indexOf('ost-aabn') === 0) html.classList.remove('ost-ind');
  });
  window.addEventListener('pageshow', function (event) {
    if (!event.persisted || !html.classList.contains('ost-ud')) return;
    try {
      sessionStorage.removeItem('ost-ud');
    } catch (error) {
      left = null;
    }
    html.classList.remove('ost-ud', 'ost-ind');
    void html.offsetWidth;
    html.classList.add('ost-ind');
  });
  document.addEventListener('click', function (event) {
    var link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      calm.matches
    )
      return;
    var url = new URL(link.href, location.href);
    if (url.origin !== OTHER) return;
    event.preventDefault();
    if (html.classList.contains('ost-ud')) return;
    var box = link.getBoundingClientRect();
    var x = box.left + box.width / 2;
    var y = box.top + box.height / 2;
    var reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    html.style.setProperty('--hx', Math.round(x) + 'px');
    html.style.setProperty('--hy', Math.round(y) + 'px');
    html.style.setProperty('--fra', Math.ceil(reach) + 'px');
    try {
      sessionStorage.setItem('ost-ud', '1');
    } catch (error) {
      left = null;
    }
    html.classList.remove('ost-ind');
    html.classList.add('ost-ud');
    url.searchParams.set('fra', 'ost');
    var gone = false;
    var go = function () {
      if (gone) return;
      gone = true;
      location.assign(url.href);
    };
    html.addEventListener('animationend', function (end) {
      if (end.animationName === 'ost-luk') go();
    });
    setTimeout(go, 800);
  });
})();
