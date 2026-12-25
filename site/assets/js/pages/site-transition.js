(function () {
  const OTHER = 'https://studio.ostmedbolle.dk';
  const NS = 'http://www.w3.org/2000/svg';
  const SLICE =
    'M12 4H88A8 8 0 0 1 96 12V88A8 8 0 0 1 88 96H12A8 8 0 0 1 4 88V12A8 8 0 0 1 12 4Z' +
    'M67 50A17 17 0 1 0 33 50A17 17 0 1 0 67 50Z' +
    'M26 22A6 6 0 1 0 14 22A6 6 0 1 0 26 22Z' +
    'M85 24A7 7 0 1 0 71 24A7 7 0 1 0 85 24Z' +
    'M29 78A5 5 0 1 0 19 78A5 5 0 1 0 29 78Z' +
    'M84 80A4 4 0 1 0 76 80A4 4 0 1 0 84 80Z';
  const DOTS =
    'M48.5 84A2.5 2.5 0 1 0 43.5 84A2.5 2.5 0 1 0 48.5 84Z' +
    'M88 52A2 2 0 1 0 84 52A2 2 0 1 0 88 52Z' +
    'M16.5 50A2.5 2.5 0 1 0 11.5 50A2.5 2.5 0 1 0 16.5 50Z' +
    'M56 14A2 2 0 1 0 52 14A2 2 0 1 0 56 14Z';
  const html = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let left = null;
  let moved = [];
  try {
    left = sessionStorage.getItem('ost-ud');
    sessionStorage.removeItem('ost-ud');
  } catch (error) {
    left = null;
  }
  addEventListener('pagereveal', function (event) {
    let story = 0;
    try {
      story = Number(sessionStorage.getItem('bmo-historie')) || 0;
      sessionStorage.removeItem('bmo-historie');
    } catch (error) {
      story = 0;
    }
    if (!event.viewTransition || Date.now() - story > 5000) return;
    html.classList.add('fra-historie');
    const done = function () {
      html.classList.remove('fra-historie');
    };
    event.viewTransition.finished.then(done, done);
  });
  addEventListener('pagereveal', function (event) {
    const act = window.navigation && navigation.activation;
    const from = act && act.from && act.from.url;
    if (!event.viewTransition || !from || new URL(from).pathname.indexOf('/havet/') !== 0) return;
    html.classList.add('fra-havet');
    const done = function () {
      html.classList.remove('fra-havet');
    };
    event.viewTransition.finished.then(done, done);
  });
  const query = new URLSearchParams(location.search);
  const entry = performance.getEntriesByType('navigation')[0];
  if (query.get('fra') === 'ost') {
    query.delete('fra');
    const rest = query.toString();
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
  const path = function (d, look) {
    const node = document.createElementNS(NS, 'path');
    node.setAttribute('d', d);
    if (look) node.setAttribute('class', look);
    return node;
  };
  const pushPage = function (x, y) {
    Array.prototype.forEach.call(document.body.children, function (node) {
      if (/^(SCRIPT|STYLE|TEMPLATE|LINK)$/.test(node.tagName) || !node.getClientRects().length)
        return;
      const box = node.getBoundingClientRect();
      node.style.transformOrigin =
        Math.round(x - box.left) + 'px ' + Math.round(y - box.top) + 'px';
      moved.push(
        node.animate(
          [
            { scale: '1', filter: 'blur(0)', opacity: 1 },
            { opacity: 0.9, offset: 0.5 },
            { scale: '2.6', filter: 'blur(12px)', opacity: 0 },
          ],
          { duration: 1200, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' },
        ),
      );
    });
  };
  const flySlice = function (x, y, reach, size, delay) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('class', 'ost-skive');
    svg.setAttribute('aria-hidden', 'true');
    const shadow = path(SLICE, 's');
    shadow.setAttribute('transform', 'translate(3 3)');
    svg.append(shadow, path(SLICE, ''), path(DOTS, 'p'));
    document.body.append(svg);
    const from = 0.12;
    const to = (reach / (size * 0.17)) * 1.08;
    const step = Math.pow(to / from, 1 / 3);
    const turn = Math.random() * 24 - 12;
    const spin = Math.random() < 0.5 ? -10 : 10;
    const at = function (scale, share) {
      return (
        'translate(' +
        Math.round(x - size / 2) +
        'px,' +
        Math.round(y - size / 2) +
        'px) rotate(' +
        (turn + spin * share).toFixed(1) +
        'deg) scale(' +
        scale.toFixed(3) +
        ')'
      );
    };
    moved.push(
      svg.animate(
        [
          { transform: at(from, 0), opacity: 0 },
          { transform: at(from * step, 1 / 3), opacity: 1, offset: 1 / 3 },
          { transform: at(from * step * step, 2 / 3), opacity: 1, offset: 2 / 3 },
          { transform: at(to, 1), opacity: 0 },
        ],
        { duration: 800, delay: delay, easing: 'cubic-bezier(.3,0,.75,1)', fill: 'both' },
      ),
    );
  };
  const settle = function () {
    moved.forEach(function (animation) {
      const node = animation.effect && animation.effect.target;
      animation.cancel();
      if (!node) return;
      if (node.classList.contains('ost-skive')) node.remove();
      else node.style.transformOrigin = '';
    });
    moved = [];
  };
  window.addEventListener('pageshow', function (event) {
    if (!event.persisted || !html.classList.contains('ost-ud')) return;
    try {
      sessionStorage.removeItem('ost-ud');
    } catch (error) {
      left = null;
    }
    settle();
    html.classList.remove('ost-ud', 'ost-ind');
    void html.offsetWidth;
    html.classList.add('ost-ind');
  });
  document.addEventListener('click', function (event) {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== OTHER) return;
    url.searchParams.set('tema', html.classList.contains('dark') ? 'dark' : 'light');
    link.href = url.href;
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      calm.matches
    )
      return;
    event.preventDefault();
    if (html.classList.contains('ost-ud')) return;
    const box = link.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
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
    let gone = false;
    const go = function () {
      if (gone) return;
      gone = true;
      location.assign(url.href);
    };
    html.addEventListener('animationend', function (end) {
      if (end.animationName === 'ost-luk') go();
    });
    setTimeout(go, 2200);
    try {
      pushPage(x, y);
      const size = Math.round(Math.min(innerWidth, innerHeight) * 0.5);
      [120, 360, 600].forEach(function (delay) {
        flySlice(x, y, reach, size, delay);
      });
    } catch (error) {
      settle();
    }
  });
})();
