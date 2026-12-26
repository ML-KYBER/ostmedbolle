/** A canvas that stands nowhere on the page, and its pen. */
export const makeCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
};

export const loadImage = address =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`image ${address.slice(0, 80)}`));
    image.src = address;
  });

/** The address of a drawing that only exists as text. */
export const svgAddress = source =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;

/** The site's two typefaces, there before anything is written on a canvas. */
export const lettersReady = () =>
  Promise.all([
    document.fonts.load('400 120px "Caveat Brush"'),
    document.fonts.load('700 36px "DM Sans"'),
  ]).catch(() => {});

export const pngOf = canvas =>
  new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('picture'))), 'image/png'),
  );
