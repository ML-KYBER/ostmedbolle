import { root } from '../front/dom.js';

const DAY = {
  base: '#F9F3E8',
  veil: 0.5,
  ink: '#2B1D14',
  wall: '#F1DFC0',
  tile: '#EADBC2',
  grout: 'rgba(43,29,20,.13)',
  wood: '#B98356',
  woodDark: '#8A5A3A',
  sky: '#BFE3F6',
  skyHigh: '#7EC1EC',
  cloud: '#FFFFFF',
  roofs: '#9FB7C9',
  brick: '#C9714B',
  brickDark: '#A35638',
  glow: '#FFB43F',
  jars: ['#9CC9B4', '#E7B3A0', '#C4B6DF', '#A9C8E6'],
  sack: '#E4D3B4',
  felt: '#3E8E68',
  feltMark: 'rgba(255,249,238,.13)',
};

export const NIGHT = {
  base: '#141B2F',
  veil: 0.42,
  ink: '#0A0E1A',
  wall: '#27304E',
  tile: '#2A3354',
  grout: 'rgba(237,239,250,.08)',
  wood: '#5E4532',
  woodDark: '#3F2D21',
  sky: '#1C2858',
  skyHigh: '#0A1030',
  cloud: '#FFE9A8',
  roofs: '#10162E',
  brick: '#6A3A2E',
  brickDark: '#4E2A21',
  glow: '#FF8A3D',
  jars: ['#4F7A6C', '#7A5650', '#5E5684', '#4F6688'],
  sack: '#6B6052',
  felt: '#1D4A37',
  feltMark: 'rgba(237,239,250,.07)',
};

const DAY_BOARD = {
  board: '#FFF9EE',
  check: '#F5E9D3',
  line: '#2B1D14',
  shadow: '#2B1D14',
  dots: 'rgba(43,29,20,.07)',
  dash: 'rgba(224,80,29,.45)',
  hard: '#5A4636',
  prompt: '#E0501D',
  promptEdge: '#F9F3E8',
  mark: 'rgba(43,29,20,.2)',
  markText: 'rgba(43,29,20,.45)',
  rockGlow: '',
};

const NIGHT_BOARD = {
  board: '#26315A',
  check: '#2D3965',
  line: '#EDEFFA',
  shadow: '#070A14',
  dots: 'rgba(237,239,250,.08)',
  dash: 'rgba(255,143,103,.65)',
  hard: '#B9A694',
  prompt: '#FFB43F',
  promptEdge: '#141B2F',
  mark: 'rgba(237,239,250,.3)',
  markText: 'rgba(237,239,250,.65)',
  rockGlow: 'rgba(255,226,168,.55)',
};

export const night = () => root.classList.contains('dark');

export const boardColors = () => (night() ? NIGHT_BOARD : DAY_BOARD);
export const sceneColors = () => (night() ? NIGHT : DAY);
