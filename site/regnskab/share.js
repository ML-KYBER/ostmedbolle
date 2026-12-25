import { createElement } from './elements.js';
import { makePicture } from './picture.js';

const FILE_NAME = 'bolleregnskabet.png';

const download = blob => {
  const link = createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = FILE_NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
};

export const sharePicture = async (button, facts) => {
  const label = button.textContent;
  button.textContent = 'Laver billede…';
  try {
    const blob = await makePicture(facts);
    const file = new File([blob], FILE_NAME, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], title: 'Bolleregnskabet' });
    else download(blob);
    button.textContent = label;
  } catch (error) {
    const cancelled = error?.name === 'AbortError';
    button.textContent = cancelled ? label : 'Det gik ikke';
    if (!cancelled)
      setTimeout(() => {
        button.textContent = label;
      }, 2000);
  }
};
