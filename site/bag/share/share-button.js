import { byId } from '../../assets/js/core/elements.js';
import { makeSharePicture } from './share-picture.js';
import { shareResult } from './share.js';

export const createShareButton = ({ refs, display }) => {
  const link = byId('hent');
  let current = null;
  let download = null;

  const picture = item => {
    item.picture ??= makeSharePicture({ stage: display.isDrawn ? null : display, ...item });
    return item.picture;
  };

  const clearDownload = () => {
    if (download) URL.revokeObjectURL(download);
    download = null;
    link.hidden = true;
    link.removeAttribute('href');
  };

  const offer = blob => {
    download = URL.createObjectURL(blob);
    link.href = download;
    link.hidden = false;
  };

  refs.del.addEventListener('click', async () => {
    const item = current;
    if (!item) return;
    const { message, blob } = await shareResult(item.scores, item.bake, () => picture(item));
    if (item !== current) return;
    refs.besked.textContent = message;
    clearDownload();
    if (blob) offer(blob);
  });

  return {
    hold: (bake, scores) => {
      current = { bake, scores, picture: null };
      clearDownload();
      refs.del.disabled = true;
      refs.besked.textContent = '';
    },
    drop: () => {
      current = null;
      clearDownload();
    },
    prepare: () => {
      const item = current;
      if (!item) return;
      picture(item)
        .catch(() => {})
        .then(() => {
          if (item === current) refs.del.disabled = false;
        });
    },
  };
};
