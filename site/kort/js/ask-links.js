export const addToHistory = (history, text, max = 5) => {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return history;
  const key = clean.toLowerCase();
  return [clean, ...history.filter(item => item.toLowerCase() !== key)].slice(0, max);
};

export const questionToHash = text => `#spoerg=${encodeURIComponent(text.trim())}`;

export const questionFromHash = hash => {
  const match = /^#spoerg(?:=(.*))?$/.exec(hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1] ?? '').slice(0, 200);
  } catch {
    return '';
  }
};
