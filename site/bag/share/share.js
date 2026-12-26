import { shareOrCopy, sharePicture } from '../../assets/js/core/share.js';
import { shareText } from '../bake/compare.js';
import { encodeSeed } from '../bake/seed.js';

const TITLE = 'Bollesimulatoren';
const FILE = 'bollesimulatoren.png';

const shareUrl = bake => `${location.origin}${location.pathname}#${encodeSeed(bake)}`;

const MESSAGES = {
  shared: 'Delt.',
  cancelled: '',
  copied: 'Teksten og linket er kopieret.',
  failed: 'Kopiér linket fra adresselinjen.',
};

export const shareResult = async (scores, bake, makePicture) => {
  const text = shareText(scores, shareUrl(bake));
  const blob = await makePicture().catch(() => null);
  if (blob) {
    const file = new File([blob], FILE, { type: 'image/png' });
    const sent = await sharePicture(file, { title: TITLE, text });
    if (sent !== 'missing') return { message: MESSAGES[sent], blob: null };
  }
  return { message: MESSAGES[await shareOrCopy({ title: TITLE, text }, text)], blob };
};
