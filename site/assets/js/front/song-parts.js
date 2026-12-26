import { songPanel, songView } from '../core/dom.js';
import { compactLayout, wideLayout } from '../core/config.js';

export const player = { track: null };

export const playerBar = songPanel.querySelector('.spiller');
export const nowPlaying = playerBar.querySelector('.nu');
export const songCard = songPanel.querySelector('.card');
export const listHeading = songPanel.querySelector('#plist-h');
export const songList = songPanel.querySelector('ol');
export const backButton = songPanel.querySelector('.tilbage');
export const viewControls = songView.querySelector('.styr');
export const viewCover = songView.querySelector('.omslag');
export const viewTitle = songView.querySelector('h2');

export const usesPlayerBar = () => compactLayout.matches && !wideLayout.matches;

export const onSongPage = () => songPanel.classList.contains('paa-sang');
