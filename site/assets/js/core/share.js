/** The device's own share sheet: 'shared', 'cancelled', or 'missing' when it cannot be used. */
export const openSheet = async data => {
  if (!navigator.share) return 'missing';
  try {
    await navigator.share(data);
    return 'shared';
  } catch (error) {
    return error?.name === 'AbortError' ? 'cancelled' : 'missing';
  }
};

export const copyText = async text => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** Copies the text where there is no sheet: then the answer is 'copied' or 'failed'. */
export const shareOrCopy = async (data, text) => {
  const sent = await openSheet(data);
  if (sent !== 'missing') return sent;
  return (await copyText(text)) ? 'copied' : 'failed';
};

export const sharePicture = async (file, data) =>
  navigator.canShare?.({ files: [file] }) ? openSheet({ files: [file], ...data }) : 'missing';
