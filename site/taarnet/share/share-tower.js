import { oneDecimal } from '../../assets/js/core/text.js';
import { copyText, openSheet, shareOrCopy, sharePicture } from '../../assets/js/core/share.js';

const TITLE = 'Bolletårnet';
const FILE = 'bolletaarnet.png';

const towerUrl = () => `${location.origin}/taarnet/`;
const nicheUrl = niche => `${location.origin}/taarnet/#${niche.slug}`;

const MESSAGES = {
  shared: 'Delt.',
  cancelled: '',
  copied: 'Linket er kopieret.',
  failed: 'Kopiér linket fra adresselinjen.',
};

const save = blob => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = FILE;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
};

export const shareNiche = async niche => {
  const url = nicheUrl(niche);
  const text = `${niche.name} i Bolletårnet`;
  return MESSAGES[await shareOrCopy({ title: TITLE, text, url }, `${text} ${url}`)];
};

export const shareRide = async (seconds, makePicture) => {
  const url = towerUrl();
  const text = `Jeg trillede ned fra Bolletårnet på ${oneDecimal(seconds)} sekunder.`;
  const blob = await makePicture();
  const file = new File([blob], FILE, { type: 'image/png' });
  const sent = await sharePicture(file, { title: TITLE, text: `${text} ${url}` });
  if (sent !== 'missing') return MESSAGES[sent];
  const link = await openSheet({ title: TITLE, text, url });
  if (link !== 'missing') return MESSAGES[link];
  save(blob);
  return (await copyText(`${text} ${url}`))
    ? 'Billedet er gemt, og linket er kopieret.'
    : 'Billedet er gemt.';
};
