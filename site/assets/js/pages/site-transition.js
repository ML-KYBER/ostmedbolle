{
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
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let moved = [];

  const take = key => {
    try {
      const value = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      return value;
    } catch {
      return null;
    }
  };
  const markDuring = (transition, name) => {
    html.classList.add(name);
    const done = () => html.classList.remove(name);
    transition.finished.then(done, done);
  };

  const left = take('ost-ud');
  addEventListener('pagereveal', event => {
    const storyAt = Number(take('bmo-historie')) || 0;
    if (!event.viewTransition || Date.now() - storyAt > 5000) return;
    markDuring(event.viewTransition, 'fra-historie');
  });
  addEventListener('pagereveal', event => {
    const from = window.navigation?.activation?.from?.url;
    if (!event.viewTransition || !from || !new URL(from).pathname.startsWith('/havet/')) return;
    markDuring(event.viewTransition, 'fra-havet');
  });
  const query = new URLSearchParams(location.search);
  const entry = performance.getEntriesByType('navigation')[0];
  if (query.get('fra') === 'ost') {
    query.delete('fra');
    const rest = query.toString();
    const address = location.pathname + (rest ? `?${rest}` : '') + location.hash;
    history.replaceState(history.state, '', address);
    if (!calm.matches) html.classList.add('ost-ind');
  } else if (left && entry?.type === 'back_forward' && !calm.matches) {
    html.classList.add('ost-ind');
  }
  html.addEventListener('animationend', event => {
    if (event.animationName.startsWith('ost-aabn')) html.classList.remove('ost-ind');
  });
  const path = (d, look) => {
    const node = document.createElementNS(NS, 'path');
    node.setAttribute('d', d);
    if (look) node.setAttribute('class', look);
    return node;
  };
  const pushPage = (x, y) => {
    for (const node of document.body.children) {
      if (/^(SCRIPT|STYLE|TEMPLATE|LINK)$/.test(node.tagName) || !node.getClientRects().length)
        continue;
      const box = node.getBoundingClientRect();
      node.style.transformOrigin = `${Math.round(x - box.left)}px ${Math.round(y - box.top)}px`;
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
    }
  };
  const flySlice = (x, y, reach, size, delay) => {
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
    const cornerX = Math.round(x - size / 2);
    const cornerY = Math.round(y - size / 2);
    const at = (scale, share) =>
      `translate(${cornerX}px,${cornerY}px) rotate(${(turn + spin * share).toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    moved.push(
      svg.animate(
        [
          { transform: at(from, 0), opacity: 0 },
          { transform: at(from * step, 1 / 3), opacity: 1, offset: 1 / 3 },
          { transform: at(from * step * step, 2 / 3), opacity: 1, offset: 2 / 3 },
          { transform: at(to, 1), opacity: 0 },
        ],
        { duration: 800, delay, easing: 'cubic-bezier(.3,0,.75,1)', fill: 'both' },
      ),
    );
  };
  const settle = () => {
    for (const animation of moved) {
      const node = animation.effect?.target;
      animation.cancel();
      if (!node) continue;
      if (node.classList.contains('ost-skive')) node.remove();
      else node.style.transformOrigin = '';
    }
    moved = [];
  };
  addEventListener('pageshow', event => {
    if (!event.persisted || !html.classList.contains('ost-ud')) return;
    take('ost-ud');
    settle();
    html.classList.remove('ost-ud', 'ost-ind');
    void html.offsetWidth;
    html.classList.add('ost-ind');
  });
  const isPlainClick = event =>
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey;
  document.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== OTHER) return;
    url.searchParams.set('tema', html.classList.contains('dark') ? 'dark' : 'light');
    link.href = url.href;
    if (!isPlainClick(event) || calm.matches) return;
    event.preventDefault();
    if (html.classList.contains('ost-ud')) return;
    const box = link.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    html.style.setProperty('--hx', `${Math.round(x)}px`);
    html.style.setProperty('--hy', `${Math.round(y)}px`);
    html.style.setProperty('--fra', `${Math.ceil(reach)}px`);
    try {
      sessionStorage.setItem('ost-ud', '1');
    } catch {}
    html.classList.remove('ost-ind');
    html.classList.add('ost-ud');
    url.searchParams.set('fra', 'ost');
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      location.assign(url.href);
    };
    html.addEventListener('animationend', end => {
      if (end.animationName === 'ost-luk') go();
    });
    setTimeout(go, 2200);
    try {
      pushPage(x, y);
      const size = Math.round(Math.min(innerWidth, innerHeight) * 0.5);
      for (const delay of [120, 360, 600]) flySlice(x, y, reach, size, delay);
    } catch {
      settle();
    }
  });
}
