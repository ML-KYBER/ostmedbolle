export const query = selector => document.querySelector(selector);

export const root = document.documentElement;

export const rainCanvas = query('.rain'),
  ctx = rainCanvas.getContext('2d'),
  lightsCanvas = query('.lights'),
  lightsCtx = lightsCanvas.getContext('2d');

export const hud = query('.hud'),
  scoreEl = query('.score'),
  comboEl = query('.combo'),
  livesEl = query('.lives'),
  hintEl = query('.hint'),
  statEl = query('.stat'),
  gameStage = query('.stage'),
  pauseMenu = query('.pause');

export const gameOverEl = query('.over'),
  resultLeadEl = query('.over .lead'),
  resultEl = query('.res'),
  bestEl = query('.best'),
  playButton = query('.play'),
  logo = query('.logo');

export const scoreForm = query('.save'),
  nameInput = query('.nm'),
  saveButton = query('.save button'),
  savedMessage = query('.saved'),
  boardList = query('.board ol');

export const boardTabs = [...document.querySelectorAll('.tab')],
  soundButton = query('.snd');

export const hero = {
  main: query('main'),
  h1: query('h1'),
  sign: query('.skilt'),
  img: query('.logo img'),
  ring: query('.ring'),
  buttons: [...document.querySelectorAll('main .btn')],
};

export const themeMeta = query('meta[name="theme-color"]'),
  modeButton = query('.mode'),
  logoImages = document.querySelectorAll('.logo img');

export const songButton = query('.song'),
  songPanel = query('#sange'),
  songView = query('#sang'),
  trackButtons = [...songPanel.querySelectorAll('.track')],
  songAudio = new Audio();

export const gamePanel = query('#spil'),
  gameButtons = [...gamePanel.querySelectorAll('.gm')];

export const footer = query('footer');
