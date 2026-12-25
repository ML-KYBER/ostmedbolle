import { bunSprites } from '../canvas/sprites.js';
import { BUN_ASPECT, INK } from '../core/config.js';
import { setPaused } from '../games/session.js';
import { root } from '../core/dom.js';

export const pageTitle = document.title;
const favicon = document.querySelector('link[rel="icon"]');
const faviconHref = favicon ? favicon.href : '';

let sadIconUrl = '';
let welcomeTimer = 0;

const drawSadIcon = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const iconCtx = canvas.getContext('2d');
  iconCtx.drawImage(bunSprites[0], 0, 12, 64, 64 * BUN_ASPECT);
  iconCtx.fillStyle = INK;
  iconCtx.strokeStyle = INK;
  iconCtx.lineWidth = 3;
  iconCtx.lineCap = 'round';
  for (const x of [24, 40]) {
    iconCtx.beginPath();
    iconCtx.arc(x, 22, 3.2, 0, Math.PI * 2);
    iconCtx.fill();
  }
  iconCtx.beginPath();
  iconCtx.moveTo(18, 17);
  iconCtx.lineTo(26, 14);
  iconCtx.moveTo(46, 17);
  iconCtx.lineTo(38, 14);
  iconCtx.stroke();
  iconCtx.beginPath();
  iconCtx.arc(32, 33, 6, Math.PI * 1.15, Math.PI * 1.85);
  iconCtx.stroke();
  iconCtx.fillStyle = '#5BB8E8';
  iconCtx.beginPath();
  iconCtx.moveTo(21, 25);
  iconCtx.quadraticCurveTo(16, 32, 21, 35);
  iconCtx.quadraticCurveTo(26, 32, 21, 25);
  iconCtx.fill();
  return canvas.toDataURL('image/png');
};

export function setupTabTitle() {
  document.addEventListener('visibilitychange', () => {
    clearTimeout(welcomeTimer);
    if (document.hidden) {
      setPaused(true);
      document.title = 'Kom tilbage, bollen bliver kold';
      if (favicon && bunSprites.length) favicon.href = sadIconUrl || (sadIconUrl = drawSadIcon());
    } else {
      document.title = 'Velkommen tilbage!';
      if (favicon) favicon.href = faviconHref;
      welcomeTimer = setTimeout(() => {
        document.title = root.classList.contains('kort') ? 'Bollekortet' : pageTitle;
      }, 2500);
    }
  });
}
