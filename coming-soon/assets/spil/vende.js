window.bmoSpil.vende = k => {
  const { snd, stage, clamp } = k;
  const svg = d => `<svg viewBox="0 0 64 64" fill="none" stroke="#2B1D14" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
  const MOT = [
    ['Bolle', '<img src="assets/bun-1.svg" alt="">'],
    ['Ost', svg('<path d="M8 50h48V16Z" fill="#FFD54A" stroke="none"/><path d="M8 50h48v-7H17.9Z" fill="#FFB43F" stroke="none"/><circle cx="42" cy="37" r="4" fill="#E8B53A" stroke="none"/><circle cx="30" cy="44" r="3" fill="#E8B53A" stroke="none"/><circle cx="48" cy="27" r="3" fill="#E8B53A" stroke="none"/><path d="M8 50h48V16Z"/>')],
    ['Smør', svg('<path d="M8 30 32 20 56 30 32 40Z" fill="#FFF3B0"/><path d="M8 30v12l24 10V40Z" fill="#FFE27A"/><path d="M56 30v12L32 52V40Z" fill="#FFD54A"/><path d="M24 28c3-3 9-3 12 0"/>')],
    ['Kaffe', svg('<path d="M14 28h32v12a16 16 0 0 1-32 0Z" fill="#FFF9EE"/><path d="M46 32h3a6 6 0 0 1 0 12h-4"/><ellipse cx="30" cy="28" rx="16" ry="4" fill="#6B3E1F"/><path d="M24 20c-3-4 3-6 0-10M34 20c-3-4 3-6 0-10M10 58h40"/>')],
    ['Rugbrød', svg('<rect x="12" y="10" width="40" height="44" rx="9" fill="#5A3A22"/><rect x="18" y="16" width="28" height="32" rx="6" fill="#7A4E2E" stroke="none"/><g fill="#E9D3A6" stroke="none"><ellipse cx="25" cy="23" rx="2.4" ry="1.5"/><ellipse cx="37" cy="27" rx="2.4" ry="1.5"/><ellipse cx="28" cy="35" rx="2.4" ry="1.5"/><ellipse cx="39" cy="40" rx="2.4" ry="1.5"/><ellipse cx="24" cy="43" rx="2.4" ry="1.5"/></g>')],
    ['Kanelsnegl', svg('<circle cx="32" cy="32" r="22" fill="#D9A066"/><path d="M32 32a3 3 0 0 1 6 0a7 7 0 0 1-14 0a11 11 0 0 1 22 0a15 15 0 0 1-30 0a19 19 0 0 1 38 0" stroke="#8B5A2B" stroke-width="3.5"/>')],
    ['Croissant', svg('<path d="M6 46C10 20 54 20 58 46C50 38 44 36 32 36S14 38 6 46Z" fill="#E8A04A"/><path d="M20 30l3 7M32 27v9M44 30l-3 7"/>')],
    ['Mælk', svg('<path d="M20 22 32 10 44 22V56H20Z" fill="#FFFFFF"/><path d="M20 32h24v14H20Z" fill="#7FB8E0"/><path d="M20 22h24"/>')],
    ['Hjerte', svg('<path d="M32 54C12 40 8 26 18 18c6-5 12-2 14 4 2-6 8-9 14-4 10 8 6 22-14 36Z" fill="#FF632C"/>')],
    ['BMO-logoet', '<img src="assets/bmo-logo.webp" alt="" class="vk-logo">']
  ];
  const ROUNDS = [[6, 50], [8, 70], [10, 90]];
  const CSS = '.vs{position:absolute;display:grid;gap:var(--g);grid-template-columns:repeat(var(--n),var(--s))}'
    + '.vk{position:relative;width:var(--s);height:var(--s);padding:0;border:0;background:none;cursor:pointer;perspective:600px;-webkit-tap-highlight-color:transparent}'
    + '.vk-in{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .4s cubic-bezier(.3,1.35,.5,1)}'
    + '.vk.up .vk-in,.vk.ok .vk-in{transform:rotateY(180deg)}'
    + '.vk-b,.vk-f{position:absolute;inset:0;display:grid;place-items:center;border:2px solid #2B1D14;border-radius:16%;box-shadow:3px 3px 0 #2B1D14;-webkit-backface-visibility:hidden;backface-visibility:hidden;transition:visibility 0s .18s}'
    + '.vk-b{background:radial-gradient(circle,rgba(255,249,238,.55) 17%,transparent 20%) 0 0/25% 25%,#FF632C}'
    + '.vk-f{background:#FFF9EE;transform:rotateY(180deg);visibility:hidden}'
    + '.vk.up .vk-f,.vk.ok .vk-f{visibility:visible}'
    + '.vk.up .vk-b,.vk.ok .vk-b{visibility:hidden}'
    + '.vk-f svg,.vk-f img{width:74%;height:74%;object-fit:contain}'
    + '.vk-f .vk-logo{border-radius:50%}'
    + '.vk.ok .vk-f{background:#FFE7A0}'
    + '.vk.ok{animation:vk-ok .5s ease-out}'
    + '.vk.no{animation:vk-no .35s .35s}'
    + '.vk:focus-visible{outline:3px solid #2B1D14;outline-offset:4px;border-radius:16%}'
    + '@media (hover:hover){.vk:not(.up):not(.ok):hover .vk-in{transform:rotateY(16deg)}}'
    + '@keyframes vk-ok{40%{transform:scale(1.1) rotate(-3deg)}}'
    + '@keyframes vk-no{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}'
    + '.vs-pop,.vs-msg{position:absolute;margin:0;pointer-events:none;font-family:"Caveat Brush",cursive;color:#E0501D;text-shadow:0 0 4px #F9F3E8,0 0 4px #F9F3E8,0 0 2px #F9F3E8;white-space:nowrap}'
    + '.vs-pop{font-size:2rem;transform:translate(-50%,-50%);animation:vs-pop .8s ease-out forwards}'
    + '.vs-msg{left:50%;max-width:none;padding:.12em .55em .02em;font-size:clamp(2rem,8vw,3.2rem);line-height:1.1;text-shadow:none;background:#FFF9EE;border:2px solid #2B1D14;border-radius:999px;box-shadow:3px 3px 0 #2B1D14;transform:translate(-50%,-50%);animation:vs-msg 1.4s ease-out forwards}'
    + '@keyframes vs-pop{to{transform:translate(-50%,-150%);opacity:0}}'
    + '@keyframes vs-msg{0%{opacity:0;transform:translate(-50%,-50%) scale(.6)}15%{opacity:1;transform:translate(-50%,-50%) scale(1.06)}25%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1)}}'
    + '@media (prefers-reduced-motion:reduce){.vk-in,.vk-b,.vk-f{transition:none}.vk.ok,.vk.no{animation:none}}';
  let S = null, css = null;

  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const fit = () => {
    if (!S || !S.cards.length) return;
    const n = S.cards.length, land = k.W > k.H;
    const [c, r] = n === 12 ? (land ? [4, 3] : [3, 4]) : n === 16 ? [4, 4] : (land ? [5, 4] : [4, 5]);
    const top = k.top + 12, aw = k.W - 32, ah = k.H - top - 24, g = Math.round(clamp(Math.min(aw, ah) * 0.025, 6, 14));
    const s = Math.max(40, Math.floor(Math.min((aw - g * (c - 1)) / c, (ah - g * (r - 1)) / r, 140)));
    const gw = c * s + (c - 1) * g, gh = r * s + (r - 1) * g;
    S.grid.style.left = `${Math.round((k.W - gw) / 2)}px`;
    S.grid.style.top = `${Math.round(top + (ah - gh) / 2)}px`;
    S.grid.style.setProperty('--n', c);
    S.grid.style.setProperty('--s', `${s}px`);
    S.grid.style.setProperty('--g', `${g}px`);
    S.cols = c; S.mid = top + ah / 2;
  };

  const msg = t => {
    const el = document.createElement('p');
    el.className = 'vs-msg'; el.textContent = t; el.style.top = `${S.mid}px`;
    el.addEventListener('animationend', () => el.remove());
    stage.append(el);
  };

  const float = (el, t) => {
    const r = el.getBoundingClientRect(), p = document.createElement('span');
    p.className = 'vs-pop'; p.textContent = t;
    p.style.left = `${r.left + r.width / 2}px`; p.style.top = `${r.top + r.height * 0.3}px`;
    p.addEventListener('animationend', () => p.remove());
    stage.append(p);
  };

  const hide = () => {
    if (!S.bad) return;
    clearTimeout(S.badT);
    for (const c of S.bad) { c.classList.remove('up', 'no'); c.setAttribute('aria-label', 'Skjult kort'); }
    S.bad = null;
  };

  const clear = () => {
    S.wait = true;
    const bonus = Math.ceil(S.time) * 2, run = S;
    S.score += bonus;
    k.score(S.score);
    snd.combo();
    setTimeout(() => {
      if (S !== run) return;
      if (S.round < ROUNDS.length - 1) {
        msg(`Klaret! +${bonus}`);
        setTimeout(() => { if (S === run) { S.round++; deal(); } }, 1300);
      } else {
        S.done = true;
        msg('Alle runder klaret!');
        snd.gold();
        setTimeout(() => { if (S === run) k.end(); }, 1700);
      }
    }, 450);
  };

  const flip = el => {
    if (!S || S.wait || S.done || el.classList.contains('ok')) return;
    if (S.bad) { const mine = S.bad.includes(el); hide(); if (mine) return; }
    if (el.classList.contains('up')) return;
    el.classList.add('up');
    el.setAttribute('aria-label', MOT[el.dataset.m][0]);
    snd.tone('triangle', 520, 700, 0.08, 0.12);
    S.open.push(el);
    if (S.open.length < 2) return;
    const [a, b] = S.open;
    S.open = [];
    if (a.dataset.m === b.dataset.m) {
      S.streak++;
      const pts = 10 + 5 * (S.streak - 1);
      S.score += pts;
      k.score(S.score);
      for (const c of [a, b]) { c.classList.add('ok'); c.setAttribute('aria-label', `${MOT[c.dataset.m][0]}, fundet`); }
      float(b, `+${pts}`);
      snd.gold();
      if (--S.left === 0) clear();
    } else {
      S.streak = 0;
      S.bad = [a, b];
      a.classList.add('no'); b.classList.add('no');
      snd.tone('sine', 240, 170, 0.2, 0.14, 0.35);
      const run = S;
      S.badT = setTimeout(() => { if (S === run) hide(); }, 1100);
    }
  };

  const card = m => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'vk'; b.dataset.m = m;
    b.setAttribute('aria-label', 'Skjult kort');
    b.innerHTML = `<span class="vk-in"><span class="vk-b"></span><span class="vk-f">${MOT[m][1]}</span></span>`;
    b.addEventListener('click', () => flip(b));
    return b;
  };

  const deal = () => {
    const [pairs, secs] = ROUNDS[S.round], ids = shuffle(MOT.map((_, i) => i)).slice(0, pairs);
    S.cards = shuffle([...ids, ...ids]).map(card);
    S.grid.replaceChildren(...S.cards);
    S.left = pairs; S.time = secs; S.shown = -1; S.open = []; S.bad = null; S.streak = 0; S.wait = false;
    fit();
    msg(`Runde ${S.round + 1} af ${ROUNDS.length}`);
    if (k.fine) S.cards[0].focus({ preventScroll: true });
  };

  const timeout = () => {
    S.done = true;
    hide();
    for (const c of S.cards) if (!c.classList.contains('ok')) c.classList.add('up');
    msg('Tiden er gået');
    const run = S;
    setTimeout(() => { if (S === run) k.end(); }, 1700);
  };

  return {
    start() {
      if (!css) { css = document.createElement('style'); css.textContent = CSS; document.head.append(css); }
      S = { round: 0, score: 0, grid: document.createElement('div'), cards: [], open: [], bad: null, cols: 3, mid: 0, time: 0, shown: -1 };
      S.grid.className = 'vs';
      stage.replaceChildren(S.grid);
      stage.hidden = false;
      deal();
    },
    stop() {
      if (S) clearTimeout(S.badT);
      S = null;
      stage.replaceChildren();
      stage.hidden = true;
    },
    update(dt) {
      if (!S || S.wait || S.done) return;
      S.time = Math.max(0, S.time - dt);
      const t = Math.ceil(S.time);
      if (t !== S.shown) {
        S.shown = t;
        k.stat(`${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, t <= 10);
        if (t <= 5 && t > 0) snd.tone('square', 880, 880, 0.05, 0.05);
      }
      if (S.time <= 0) timeout();
    },
    resize: fit,
    key(kk) {
      if (!S) return;
      const i = S.cards.indexOf(document.activeElement), c = S.cols;
      const mv = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1, ArrowUp: -c, w: -c, ArrowDown: c, s: c }[kk];
      if (mv !== undefined) { S.cards[i < 0 ? 0 : clamp(i + mv, 0, S.cards.length - 1)].focus(); return; }
      if (kk === ' ' && i >= 0) flip(S.cards[i]);
    }
  };
};
