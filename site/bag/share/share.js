import { shareText } from '../bake/compare.js';
import { encodeSeed } from '../bake/seed.js';

const TITLE = 'Bollesimulatoren';
const FILE = 'bollesimulatoren.png';

export const shareUrl = bake => `${location.origin}${location.pathname}#${encodeSeed(bake)}`;

const withFile = async (blob, text) => {
  const file = new File([blob], FILE, { type: 'image/png' });
  if (!navigator.canShare?.({ files: [file] })) return null;
  try {
    await navigator.share({ files: [file], title: TITLE, text });
    return 'Delt.';
  } catch (error) {
    return error?.name === 'AbortError' ? '' : null;
  }
};

const withText = async text => {
  if (navigator.share) {
    try {
      await navigator.share({ title: TITLE, text });
      return 'Delt.';
    } catch (error) {
      if (error?.name === 'AbortError') return '';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'Teksten og linket er kopieret.';
  } catch {
    return 'Kopiér linket fra adresselinjen.';
  }
};

export const shareResult = async (scores, bake, makePicture) => {
  const text = shareText(scores, shareUrl(bake));
  const blob = await makePicture().catch(() => null);
  if (blob) {
    const shared = await withFile(blob, text);
    if (shared !== null) return { message: shared, blob: null };
  }
  return { message: await withText(text), blob };
};
