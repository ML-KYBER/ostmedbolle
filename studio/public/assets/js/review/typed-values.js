const COPENHAGEN = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen' });
const NUMBER = '(-?\\d{1,3}(?:\\.\\d+)?)';
const POSITIONS = [
  new RegExp(`!3d${NUMBER}!4d${NUMBER}`),
  new RegExp(`@${NUMBER},${NUMBER}`),
  new RegExp(
    `[?&](?:q|ll|query|sll|center|coordinate|destination|daddr)=${NUMBER}\\s*,\\s*${NUMBER}`,
    'i',
  ),
  new RegExp(`mlat=${NUMBER}&(?:amp;)?mlon=${NUMBER}`),
  new RegExp(`#map=\\d+/${NUMBER}/${NUMBER}`),
  new RegExp(`^geo:${NUMBER},${NUMBER}`),
  new RegExp(`^\\s*${NUMBER}\\s*[,;]?\\s+${NUMBER}\\s*$`),
  new RegExp(`^\\s*(-?\\d{1,3}\\.\\d+)\\s*,\\s*${NUMBER}\\s*$`),
  new RegExp(`^\\s*${NUMBER}\\s*,\\s*(-?\\d{1,3}\\.\\d+)\\s*$`),
];
const COMMA_POSITION = /^\s*(-?\d{1,3},\d+)\s*[;\s]\s*(-?\d{1,3},\d+)\s*$/;
const INSTAGRAM =
  /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(p|reel)\/([A-Za-z0-9_-]{5,30})(?:[/?#].*)?$/i;

export function today(now = new Date()) {
  return COPENHAGEN.format(now);
}

export function tomorrow(now = new Date()) {
  const [year, month, day] = today(now).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

export function parseDecimal(text) {
  const clean = String(text ?? '')
    .trim()
    .replace(',', '.');
  if (clean === '') return null;
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : Number.NaN;
}

function inRange(lat, lon) {
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

export function parsePosition(text) {
  let source = String(text ?? '').trim();
  if (source === '') return null;
  try {
    source = decodeURIComponent(source);
  } catch {
    source = String(text).trim();
  }
  const comma = COMMA_POSITION.exec(source);
  const found = comma
    ? [null, comma[1].replace(',', '.'), comma[2].replace(',', '.')]
    : POSITIONS.map(pattern => pattern.exec(source)).find(Boolean);
  if (!found) return null;
  const lat = Number(found[1]);
  const lon = Number(found[2]);
  return Number.isFinite(lat) && Number.isFinite(lon) && inRange(lat, lon) ? { lat, lon } : null;
}

export function normaliseLink(text) {
  const match = INSTAGRAM.exec(String(text ?? '').trim());
  if (!match) return null;
  const kind = match[1].toLowerCase();
  return { kind, link: `https://www.instagram.com/${kind}/${match[2]}/` };
}

export function priceOrNull(text) {
  const value = parseDecimal(text);
  return Number.isFinite(value) ? value : null;
}
