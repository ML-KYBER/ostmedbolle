window.bmoSpil.vende = kit => {
  const { snd: sound, stage, clamp, html } = kit;
  const svgIcon = paths =>
    `<svg viewBox="0 0 64 64" fill="none" stroke="#2B1D14" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${paths}</svg>`;
  const MOTIFS = [
    ['Bolle', '<img src="assets/bun-1.svg" alt="">'],
    [
      'Ost',
      svgIcon(
        '<path d="M8 50h48V16Z" fill="#FFD54A" stroke="none"/><path d="M8 50h48v-7H17.9Z" fill="#FFB43F" stroke="none"/><circle cx="42" cy="37" r="4" fill="#E8B53A" stroke="none"/><circle cx="30" cy="44" r="3" fill="#E8B53A" stroke="none"/><circle cx="48" cy="27" r="3" fill="#E8B53A" stroke="none"/><path d="M8 50h48V16Z"/>',
      ),
    ],
    [
      'Smør',
      svgIcon(
        '<path d="M8 30 32 20 56 30 32 40Z" fill="#FFF3B0"/><path d="M8 30v12l24 10V40Z" fill="#FFE27A"/><path d="M56 30v12L32 52V40Z" fill="#FFD54A"/><path d="M24 28c3-3 9-3 12 0"/>',
      ),
    ],
    [
      'Kaffe',
      svgIcon(
        '<path d="M14 28h32v12a16 16 0 0 1-32 0Z" fill="#FFF9EE"/><path d="M46 32h3a6 6 0 0 1 0 12h-4"/><ellipse cx="30" cy="28" rx="16" ry="4" fill="#6B3E1F"/><path d="M24 20c-3-4 3-6 0-10M34 20c-3-4 3-6 0-10M10 58h40"/>',
      ),
    ],
    [
      'Rugbrød',
      svgIcon(
        '<rect x="12" y="10" width="40" height="44" rx="9" fill="#5A3A22"/><rect x="18" y="16" width="28" height="32" rx="6" fill="#7A4E2E" stroke="none"/><g fill="#E9D3A6" stroke="none"><ellipse cx="25" cy="23" rx="2.4" ry="1.5"/><ellipse cx="37" cy="27" rx="2.4" ry="1.5"/><ellipse cx="28" cy="35" rx="2.4" ry="1.5"/><ellipse cx="39" cy="40" rx="2.4" ry="1.5"/><ellipse cx="24" cy="43" rx="2.4" ry="1.5"/></g>',
      ),
    ],
    [
      'Kanelsnegl',
      svgIcon(
        '<circle cx="32" cy="32" r="22" fill="#D9A066"/><path d="M32 32a3 3 0 0 1 6 0a7 7 0 0 1-14 0a11 11 0 0 1 22 0a15 15 0 0 1-30 0a19 19 0 0 1 38 0" stroke="#8B5A2B" stroke-width="3.5"/>',
      ),
    ],
    [
      'Croissant',
      svgIcon(
        '<path d="M6 46C10 20 54 20 58 46C50 38 44 36 32 36S14 38 6 46Z" fill="#E8A04A"/><path d="M20 30l3 7M32 27v9M44 30l-3 7"/>',
      ),
    ],
    [
      'Mælk',
      svgIcon(
        '<path d="M20 22 32 10 44 22V56H20Z" fill="#FFFFFF"/><path d="M20 32h24v14H20Z" fill="#7FB8E0"/><path d="M20 22h24"/>',
      ),
    ],
    [
      'Hjerte',
      svgIcon(
        '<path d="M32 54C12 40 8 26 18 18c6-5 12-2 14 4 2-6 8-9 14-4 10 8 6 22-14 36Z" fill="#FF632C"/>',
      ),
    ],
    ['BMO-logoet', '<img src="assets/bmo-logo.webp" alt="" class="vk-logo">'],
  ];
  const ROUNDS = [
    [6, 50],
    [8, 70],
    [10, 90],
  ];
  let game = null;

  const shuffle = items => {
    for (let i = items.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  };

  const fitGrid = () => {
    if (!game || !game.cards.length) return;
    const count = game.cards.length,
      landscape = kit.W > kit.H;
    const [cols, rows] =
      count === 12
        ? landscape
          ? [4, 3]
          : [3, 4]
        : count === 16
          ? [4, 4]
          : landscape
            ? [5, 4]
            : [4, 5];
    const top = kit.top + 12,
      areaWidth = kit.W - 32,
      areaHeight = kit.H - top - 24,
      gap = Math.round(clamp(Math.min(areaWidth, areaHeight) * 0.025, 6, 14));
    const size = Math.max(
      40,
      Math.floor(
        Math.min(
          (areaWidth - gap * (cols - 1)) / cols,
          (areaHeight - gap * (rows - 1)) / rows,
          140,
        ),
      ),
    );
    const gridWidth = cols * size + (cols - 1) * gap,
      gridHeight = rows * size + (rows - 1) * gap;
    game.grid.style.left = `${Math.round((kit.W - gridWidth) / 2)}px`;
    game.grid.style.top = `${Math.round(top + (areaHeight - gridHeight) / 2)}px`;
    game.grid.style.setProperty('--n', cols);
    game.grid.style.setProperty('--s', `${size}px`);
    game.grid.style.setProperty('--g', `${gap}px`);
    game.cols = cols;
    game.mid = top + areaHeight / 2;
  };

  const showMessage = text => {
    const el = document.createElement('p');
    el.className = 'vs-msg';
    el.textContent = text;
    el.style.top = `${game.mid}px`;
    el.addEventListener('animationend', () => el.remove());
    stage.append(el);
  };

  const floatPoints = (el, text) => {
    const rect = el.getBoundingClientRect(),
      popup = document.createElement('span');
    popup.className = 'vs-pop';
    popup.textContent = text;
    popup.style.left = `${rect.left + rect.width / 2}px`;
    popup.style.top = `${rect.top + rect.height * 0.3}px`;
    popup.addEventListener('animationend', () => popup.remove());
    stage.append(popup);
  };

  const hideMismatch = () => {
    if (!game.bad) return;
    clearTimeout(game.badT);
    for (const card of game.bad) {
      card.classList.remove('up', 'no');
      card.setAttribute('aria-label', 'Skjult kort');
    }
    game.bad = null;
  };

  const clearRound = () => {
    game.wait = true;
    const bonus = Math.ceil(game.time) * 2,
      current = game;
    game.score += bonus;
    kit.score(game.score);
    sound.combo();
    setTimeout(() => {
      if (game !== current) return;
      if (game.round < ROUNDS.length - 1) {
        showMessage(`Klaret! +${bonus}`);
        setTimeout(() => {
          if (game === current) {
            game.round++;
            dealRound();
          }
        }, 1300);
      } else {
        game.done = true;
        showMessage('Alle runder klaret!');
        sound.gold();
        setTimeout(() => {
          if (game === current) kit.end();
        }, 1700);
      }
    }, 450);
  };

  const flipCard = card => {
    if (!game || game.wait || game.done || card.classList.contains('ok')) return;
    if (game.bad) {
      const wasMismatch = game.bad.includes(card);
      hideMismatch();
      if (wasMismatch) return;
    }
    if (card.classList.contains('up')) return;
    card.classList.add('up');
    card.setAttribute('aria-label', MOTIFS[card.dataset.m][0]);
    sound.tone('triangle', 520, 700, 0.08, 0.12);
    game.open.push(card);
    if (game.open.length < 2) return;
    const [first, second] = game.open;
    game.open = [];
    if (first.dataset.m === second.dataset.m) {
      game.streak++;
      const points = 10 + 5 * (game.streak - 1);
      game.score += points;
      kit.score(game.score);
      for (const card of [first, second]) {
        card.classList.add('ok');
        card.setAttribute('aria-label', `${MOTIFS[card.dataset.m][0]}, fundet`);
      }
      floatPoints(second, `+${points}`);
      sound.gold();
      if (--game.left === 0) clearRound();
    } else {
      game.streak = 0;
      game.bad = [first, second];
      first.classList.add('no');
      second.classList.add('no');
      sound.tone('sine', 240, 170, 0.2, 0.14, 0.35);
      const current = game;
      game.badT = setTimeout(() => {
        if (game === current) hideMismatch();
      }, 1100);
    }
  };

  const makeCard = motif => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'vk';
    button.dataset.m = motif;
    button.setAttribute('aria-label', 'Skjult kort');
    button.innerHTML = html(
      `<span class="vk-in"><span class="vk-b"></span><span class="vk-f">${MOTIFS[motif][1]}</span></span>`,
    );
    button.addEventListener('click', () => flipCard(button));
    return button;
  };

  const dealRound = () => {
    const [pairs, seconds] = ROUNDS[game.round],
      motifIds = shuffle(MOTIFS.map((_, i) => i)).slice(0, pairs);
    game.cards = shuffle([...motifIds, ...motifIds]).map(makeCard);
    game.grid.replaceChildren(...game.cards);
    game.left = pairs;
    game.time = seconds;
    game.shown = -1;
    game.open = [];
    game.bad = null;
    game.streak = 0;
    game.wait = false;
    fitGrid();
    showMessage(`Runde ${game.round + 1} af ${ROUNDS.length}`);
    if (kit.fine) game.cards[0].focus({ preventScroll: true });
  };

  const timeUp = () => {
    game.done = true;
    hideMismatch();
    for (const card of game.cards) if (!card.classList.contains('ok')) card.classList.add('up');
    showMessage('Tiden er gået');
    const current = game;
    setTimeout(() => {
      if (game === current) kit.end();
    }, 1700);
  };

  return {
    start() {
      game = {
        round: 0,
        score: 0,
        grid: document.createElement('div'),
        cards: [],
        open: [],
        bad: null,
        cols: 3,
        mid: 0,
        time: 0,
        shown: -1,
      };
      game.grid.className = 'vs';
      stage.replaceChildren(game.grid);
      stage.hidden = false;
      dealRound();
    },
    stop() {
      if (game) clearTimeout(game.badT);
      game = null;
      stage.replaceChildren();
      stage.hidden = true;
    },
    update(dt) {
      if (!game || game.wait || game.done) return;
      game.time = Math.max(0, game.time - dt);
      const t = Math.ceil(game.time);
      if (t !== game.shown) {
        game.shown = t;
        kit.stat(`${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`, t <= 10);
        if (t <= 5 && t > 0) sound.tone('square', 880, 880, 0.05, 0.05);
      }
      if (game.time <= 0) timeUp();
    },
    resize: fitGrid,
    key(key) {
      if (!game) return;
      const i = game.cards.indexOf(document.activeElement),
        cols = game.cols;
      const move = {
        ArrowLeft: -1,
        a: -1,
        ArrowRight: 1,
        d: 1,
        ArrowUp: -cols,
        w: -cols,
        ArrowDown: cols,
        s: cols,
      }[key];
      if (move !== undefined) {
        game.cards[i < 0 ? 0 : clamp(i + move, 0, game.cards.length - 1)].focus();
        return;
      }
      if (key === ' ' && i >= 0) flipCard(game.cards[i]);
    },
  };
};
