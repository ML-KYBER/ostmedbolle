import { songPanel, songView } from '../core/dom.js';
import { compactLayout, wideLayout } from '../core/config.js';

export const player = { track: null };

export const playerBar = songPanel.querySelector('.spiller'),
  nowPlaying = playerBar.querySelector('.nu'),
  songCard = songPanel.querySelector('.card'),
  listHeading = songPanel.querySelector('#plist-h'),
  songList = songPanel.querySelector('ol'),
  backButton = songPanel.querySelector('.tilbage'),
  viewControls = songView.querySelector('.styr'),
  viewCover = songView.querySelector('.omslag'),
  viewTitle = songView.querySelector('h2');

export const usesPlayerBar = () => compactLayout.matches && !wideLayout.matches;

export const onSongPage = () => songPanel.classList.contains('paa-sang');
