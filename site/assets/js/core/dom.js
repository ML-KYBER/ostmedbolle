export const query = selector => document.querySelector(selector);

export const root = document.documentElement;

export const rainCanvas = query('.rain');
export const ctx = rainCanvas.getContext('2d');

export const hud = query('.hud');
export const scoreEl = query('.score');
export const comboEl = query('.combo');
export const livesEl = query('.lives');
export const hintEl = query('.hint');
export const statEl = query('.stat');
export const gameStage = query('.stage');
export const pauseMenu = query('.pause');

export const gameOverEl = query('.over');
export const resultLeadEl = query('.over .lead');
export const resultEl = query('.res');
export const bestEl = query('.best');
export const playButton = query('.play');
export const logo = query('.logo');

export const scoreForm = query('.save');
export const nameInput = query('.nm');
export const saveButton = query('.save button');
export const savedMessage = query('.saved');
export const boardList = query('.board ol');

export const boardTabs = [...document.querySelectorAll('.tab')];
export const soundButton = query('.snd');

export const hero = {
  main: query('main'),
  h1: query('h1'),
  sign: query('.skilt'),
  img: query('.logo img'),
  ring: query('.ring'),
  buttons: [...document.querySelectorAll('main .btn')],
};

export const themeMeta = query('meta[name="theme-color"]');
export const modeButton = query('.mode');
export const logoImages = document.querySelectorAll('.logo img');

export const songButton = query('.song');
export const songPanel = query('#sange');
export const songView = query('#sang');
export const trackButtons = [...songPanel.querySelectorAll('.track')];
export const songAudio = new Audio();

export const gamePanel = query('#spil');
export const gameButtons = [...gamePanel.querySelectorAll('.gm')];

export const footer = query('footer');
