/** What the map's page is right now, and what it is shown on. */

export const rootElement = document.documentElement;
export const narrowScreen = matchMedia('(max-width: 40rem)');
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
export const isEmbedded = window.parent !== window;

export const isAppleDevice = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
export const isDarkMode = () => rootElement.classList.contains('dark');

export const hasMap = () => !rootElement.classList.contains('uden-kort');

export const query = selector => document.querySelector(selector);
