export const utf8 = value =>
  typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);

export const randomBytes = size => crypto.getRandomValues(new Uint8Array(size));

export const sameBytes = (a, b) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

export const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

export const fromHex = text => Uint8Array.from(text.match(/../g) ?? [], pair => parseInt(pair, 16));

export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function wipe(...parts) {
  for (const part of parts) part?.fill(0);
}
