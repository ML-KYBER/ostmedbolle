const SHOW_MS = 1700;
const PER_LETTER_MS = 55;
const RELEASE_MS = 260;
const STUCK_MS = 20000;

export const createVoice = ({ bubble, live, text, onShow }) => {
  const said = new Set();
  let down = 0,
    pending = null,
    shownRank = 0,
    downAt = 0,
    hideTimer = 0,
    releaseTimer = 0;

  const hide = () => {
    clearTimeout(hideTimer);
    bubble.hidden = true;
    bubble.classList.remove('synlig');
  };

  const show = (line, rank) => {
    shownRank = rank;
    said.add(line);
    pending = null;
    text.textContent = line;
    live.textContent = `Bagermester Skorpe: ${line}`;
    bubble.hidden = false;
    bubble.classList.add('synlig');
    onShow?.(line);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, SHOW_MS + PER_LETTER_MS * line.length);
  };

  const say = (line, rank = 0) => {
    if (!line || said.has(line)) return false;
    if (down > 0 && performance.now() - downAt > STUCK_MS) down = 0;
    if (down > 0) {
      if (!pending || rank >= pending.rank) pending = { line, rank };
      return true;
    }
    if (rank === 0 && !bubble.hidden && shownRank > 0) return false;
    show(line, rank);
    return true;
  };

  const flush = () => {
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => {
      if (down === 0 && pending) say(pending.line, pending.rank);
    }, RELEASE_MS);
  };

  addEventListener(
    'pointerdown',
    () => {
      down++;
      downAt = performance.now();
    },
    true,
  );
  for (const kind of ['pointerup', 'pointercancel'])
    addEventListener(
      kind,
      () => {
        down = Math.max(0, down - 1);
        if (down === 0) flush();
      },
      true,
    );
  document.addEventListener('visibilitychange', () => {
    down = 0;
  });

  const clear = () => {
    pending = null;
    clearTimeout(releaseTimer);
    hide();
  };

  return {
    say,
    clear,
    hide,
    get said() {
      return [...said];
    },
    get shown() {
      return !bubble.hidden;
    },
  };
};
