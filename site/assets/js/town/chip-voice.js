const HUSH_MS = 300;

export const createVoice = ({ line, chip, particles, calm }) => {
  const queue = [];
  let talking = null;
  let turn = 0;

  const next = () => {
    talking = queue.shift() || null;
    if (!talking) return;
    line.textContent = talking.text;
    line.classList.add('vist');
    turn = setTimeout(hush, talking.stay);
    if (calm.matches || talking.still) return;
    const crest = document.querySelector('main > .logo') ?? chip;
    const at = crest.getBoundingClientRect();
    particles.burst(at.left + at.width / 2, at.top + at.height * 0.7);
  };

  const hush = () => {
    clearTimeout(turn);
    line.classList.remove('vist');
    turn = setTimeout(() => {
      line.textContent = '';
      next();
    }, HUSH_MS);
  };

  return (text, { calm: still = false, stay = 2200 } = {}) => {
    queue.push({ text, still, stay });
    queue.sort((a, b) => a.still - b.still);
    if (!talking) next();
    else if (talking.still && !still) hush();
  };
};
