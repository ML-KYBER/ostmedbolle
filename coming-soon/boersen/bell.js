const STORAGE_KEY = 'bmo-boersen-lyd';
const PARTIALS = [
  [1, 1, 3.2],
  [2.01, 0.55, 2.4],
  [2.76, 0.4, 1.8],
  [4.07, 0.22, 1.2],
  [5.43, 0.14, 0.8],
];
const BASE_HZ = 523;

const readSound = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'fra';
  } catch {
    return true;
  }
};

const writeSound = on => {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'til' : 'fra');
  } catch {}
};

let context = null;

const strike = (when, volume) => {
  const master = context.createGain();
  master.gain.setValueAtTime(volume, when);
  master.connect(context.destination);
  for (const [ratio, level, decay] of PARTIALS) {
    const oscillator = context.createOscillator(),
      gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = BASE_HZ * ratio;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(level, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(when);
    oscillator.stop(when + decay + 0.05);
  }
};

const ringBell = () => {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  context ??= new AudioContextClass();
  if (context.state === 'suspended') context.resume();
  const now = context.currentTime;
  strike(now, 0.28);
  strike(now + 0.32, 0.2);
};

const announce = text => {
  const note = document.getElementById('klokke-besked');
  if (!note) return;
  note.textContent = '';
  requestAnimationFrame(() => {
    note.textContent = text;
  });
};

export function setupBell({ bell, sound }) {
  let soundOn = readSound();
  const showSound = () => {
    sound.textContent = soundOn ? 'Lyd til' : 'Lyd fra';
    sound.setAttribute('aria-pressed', String(soundOn));
  };
  showSound();
  sound.addEventListener('click', () => {
    soundOn = !soundOn;
    writeSound(soundOn);
    showSound();
  });
  bell.addEventListener('click', () => {
    bell.classList.remove('ringer');
    void bell.offsetWidth;
    bell.classList.add('ringer');
    if (soundOn) ringBell();
    announce(soundOn ? 'Klokken ringer.' : 'Klokken ringer uden lyd.');
  });
  bell.addEventListener('animationend', () => bell.classList.remove('ringer'));
}
