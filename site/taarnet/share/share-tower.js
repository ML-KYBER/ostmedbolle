import { oneDecimal } from '../../assets/js/core/text.js';

const TITLE = 'Bolletårnet';
const FILE = 'bolletaarnet.png';

const towerUrl = () => `${location.origin}/taarnet/`;
const nicheUrl = niche => `${location.origin}/taarnet/#${niche.slug}`;

const copy = async text => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

const send = async data => {
  if (!navigator.share) return null;
  try {
    await navigator.share(data);
    return 'Delt.';
  } catch (error) {
    return error?.name === 'AbortError' ? '' : null;
  }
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
  const shared = await send({ title: TITLE, text, url });
  if (shared !== null) return shared;
  return (await copy(`${text} ${url}`))
    ? 'Linket er kopieret.'
    : 'Kopiér linket fra adresselinjen.';
};

export const shareRide = async (seconds, makePicture) => {
  const url = towerUrl();
  const text = `Jeg trillede ned fra Bolletårnet på ${oneDecimal(seconds)} sekunder.`;
  const blob = await makePicture();
  const file = new File([blob], FILE, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    const shared = await send({ files: [file], title: TITLE, text: `${text} ${url}` });
    if (shared !== null) return shared;
  }
  const shared = await send({ title: TITLE, text, url });
  if (shared !== null) return shared;
  save(blob);
  return (await copy(`${text} ${url}`))
    ? 'Billedet er gemt, og linket er kopieret.'
    : 'Billedet er gemt.';
};
