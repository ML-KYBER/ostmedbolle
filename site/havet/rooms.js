import { byId } from '../assets/js/core/elements.js';

export const rooms = { kaj: byId('kajen'), hav: byId('soen'), land: byId('land') };

export const showRoom = next => {
  document.body.dataset.sted = next;
  for (const [name, room] of Object.entries(rooms))
    room.hidden = name !== next && !(next === 'film' && name === 'hav');
};

export const fadeOut = (room, still) =>
  new Promise(resolve => {
    if (still) return resolve();
    room.hidden = false;
    requestAnimationFrame(() => {
      room.classList.add('toner');
      setTimeout(() => {
        room.classList.remove('toner');
        room.hidden = true;
        resolve();
      }, 420);
    });
  });
