import { stripMetadata } from './jpeg-clean.js';

const QUALITY = 0.92;

function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('jpeg'))),
      'image/jpeg',
      QUALITY,
    );
  });
}

export async function encodeJpeg(canvas) {
  const blob = await toBlob(canvas);
  const bytes = stripMetadata(new Uint8Array(await blob.arrayBuffer()));
  return new Blob([bytes], { type: 'image/jpeg' });
}

export function canShareFiles() {
  try {
    const probe = new File([new Blob(['x'])], 'probe.jpg', { type: 'image/jpeg' });
    return (
      typeof navigator.share === 'function' && navigator.canShare?.({ files: [probe] }) === true
    );
  } catch {
    return false;
  }
}

export async function shareJpeg(blob, name) {
  const file = new File([blob], name, { type: 'image/jpeg' });
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    if (error?.name === 'AbortError') return false;
    throw error;
  }
}
