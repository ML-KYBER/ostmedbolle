window.bmoSpil.vende = (kit, sim) => {
  if (!sim) return location.reload();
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
  const ROUNDS = sim.ROUNDS;
  let game = null,
    grid = null,
    buttons = [],
    drawn = [];
  const view = { cols: 3, mid: 0, shown: -1, deal: 0, revealed: false };

  const fitGrid = () => {
    if (!game || !buttons.length) return;
    const count = buttons.length,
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
    const top = kit.framed ? 36 : kit.top + 12,
      areaWidth = kit.W - (kit.framed ? 72 : 32),
      areaHeight = kit.H - top - (kit.framed ? 36 : 24),
      gap = Math.round(clamp(Math.min(areaWidth, areaHeight) * 0.025, 6, 14));
    const size = Math.max(
      40,
      Math.floor(
        Math.min(
          (areaWidth - gap * (cols - 1)) / cols,
          (areaHeight - gap * (rows - 1)) / rows,
          kit.framed ? Infinity : 140,
        ),
      ),
    );
    const gridWidth = cols * size + (cols - 1) * gap,
      gridHeight = rows * size + (rows - 1) * gap;
    grid.style.left = `${Math.round((kit.W - gridWidth) / 2)}px`;
    grid.style.top = `${Math.round(top + (areaHeight - gridHeight) / 2)}px`;
    grid.style.setProperty('--n', cols);
    grid.style.setProperty('--s', `${size}px`);
    grid.style.setProperty('--g', `${gap}px`);
    view.cols = cols;
    view.mid = top + areaHeight / 2;
  };

  const showMessage = text => {
    const el = document.createElement('p');
    el.className = 'vs-msg';
    el.textContent = text;
    el.style.top = `${view.mid}px`;
    el.addEventListener('animationend', () => el.remove());
    stage.append(el);
  };

  const floatPoints = (el, text) => {
    const popup = document.createElement('span');
    popup.className = 'vs-pop';
    popup.textContent = text;
    popup.style.left = `${grid.offsetLeft + el.offsetLeft + el.offsetWidth / 2}px`;
    popup.style.top = `${grid.offsetTop + el.offsetTop + el.offsetHeight * 0.3}px`;
    popup.addEventListener('animationend', () => popup.remove());
    stage.append(popup);
  };

  const makeCard = (motif, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'vk';
    button.dataset.m = motif;
    button.setAttribute('aria-label', 'Skjult kort');
    button.innerHTML = html(
      `<span class="vk-in"><span class="vk-b"></span><span class="vk-f">${MOTIFS[motif][1]}</span></span>`,
    );
    button.addEventListener('click', () => kit.input('f', index));
    return button;
  };

  const dealRound = () => {
    buttons = game.cards.map((card, i) => makeCard(card.m, i));
    drawn = buttons.map(() => '');
    grid.replaceChildren(...buttons);
    view.deal = game.deal;
    view.shown = -1;
    view.revealed = false;
    fitGrid();
    showMessage(`Runde ${game.round + 1} af ${ROUNDS.length}`);
    if (kit.fine) buttons[0].focus({ preventScroll: true });
  };

  const syncCards = () => {
    game.cards.forEach((card, i) => {
      const bad = !!game.bad && game.bad.includes(i),
        up = card.up || card.ok || view.revealed,
        look = `${up}${card.ok}${bad}`;
      if (drawn[i] === look) return;
      drawn[i] = look;
      const button = buttons[i];
      button.classList.toggle('up', up);
      button.classList.toggle('ok', card.ok);
      button.classList.toggle('no', bad);
      const name = MOTIFS[card.m][0];
      button.setAttribute(
        'aria-label',
        card.ok ? `${name}, fundet` : card.up ? name : 'Skjult kort',
      );
    });
  };

  const effect = (name, a, b) => {
    if (name === 'deal') dealRound();
    else if (name === 'flip') sound.tone('triangle', 520, 700, 0.08, 0.12);
    else if (name === 'match') {
      syncCards();
      floatPoints(buttons[a], `+${b}`);
      sound.gold();
    } else if (name === 'mismatch') sound.tone('sine', 240, 170, 0.2, 0.14, 0.35);
    else if (name === 'clear') sound.combo();
    else if (name === 'cleared') showMessage(`Klaret! +${a}`);
    else if (name === 'allDone') {
      showMessage('Alle runder klaret!');
      sound.gold();
    } else if (name === 'timeUp') {
      view.revealed = true;
      showMessage('Tiden er gået');
    }
  };

  return {
    start(state) {
      game = state;
      grid = document.createElement('div');
      grid.className = 'vs';
      stage.replaceChildren(grid);
      stage.hidden = false;
      dealRound();
    },
    stop() {
      game = null;
      grid = null;
      buttons = [];
      stage.replaceChildren();
      stage.hidden = true;
    },
    effect,
    update() {
      if (!game || game.wait || game.done) return;
      const t = Math.ceil(game.time);
      if (t !== view.shown) {
        view.shown = t;
        kit.stat(`${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`, t <= 10);
        if (t <= 5 && t > 0) sound.tone('square', 880, 880, 0.05, 0.05);
      }
    },
    draw() {
      if (game) kit.scenery('felt');
      if (game && view.deal === game.deal) syncCards();
    },
    resize: fitGrid,
    key(key, down) {
      if (!game || !down) return;
      const i = buttons.indexOf(document.activeElement),
        cols = view.cols;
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
        buttons[i < 0 ? 0 : clamp(i + move, 0, buttons.length - 1)].focus();
        return;
      }
      if (key === ' ' && i >= 0) kit.input('f', i);
    },
  };
};
