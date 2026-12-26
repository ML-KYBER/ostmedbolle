import { wornHat } from '../../assets/js/kiosk/hats.js';
import { CARD } from '../game/lines.js';
import { openCard } from './card.js';
import { button, el } from './dom.js';
import { makePostcard } from './postcard-picture.js';

const FILE = 'bollehavet-postkort.png';
const PATH = '/havet/';

export function openPostcard({ hat = wornHat() } = {}) {
  return openCard({
    title: CARD.title,
    className: 'blad-postkort',
    build: body => {
      const picture = el('img', { class: 'postkort-billede', alt: CARD.title });
      const said = el('p', { class: 'postkort-sagt', role: 'status' });
      const address = new URL(PATH, location.origin).href;
      let file = null;
      let url = '';

      const share = button(
        CARD.share,
        async () => {
          try {
            if (file && navigator.canShare?.({ files: [file] })) {
              await navigator.share({ files: [file], url: address, title: CARD.title });
              said.textContent = CARD.shared;
            } else {
              await navigator.clipboard.writeText(address);
              said.textContent = CARD.copied;
            }
          } catch (error) {
            if (error.name !== 'AbortError') said.textContent = CARD.failed;
          }
        },
        'kn-ost',
      );
      const save = button(CARD.save, () => {
        if (!url) return;
        el('a', { href: url, download: FILE }).click();
      });
      body.append(picture, el('div', { class: 'raekke' }, share, save), said);

      makePostcard(hat)
        .then(canvas => {
          url = canvas.toDataURL('image/png');
          picture.src = url;
          canvas.toBlob(blob => {
            if (blob) file = new File([blob], FILE, { type: 'image/png' });
          }, 'image/png');
        })
        .catch(() => (said.textContent = CARD.failed));
    },
  });
}
