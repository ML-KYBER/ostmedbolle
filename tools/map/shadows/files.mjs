import { closeSync, openSync, readSync, statSync, writeSync } from 'node:fs';

const STEP = 1 << 28;

export const readShared = (file, ArrayType) => {
  const bytes = new Uint8Array(new SharedArrayBuffer(statSync(file).size));
  const handle = openSync(file, 'r');
  for (let at = 0; at < bytes.length;)
    at += readSync(handle, bytes, at, Math.min(STEP, bytes.length - at), at);
  closeSync(handle);
  return new ArrayType(bytes.buffer);
};

export const writeArray = (file, values) => {
  const bytes = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
  const handle = openSync(file, 'w');
  for (let at = 0; at < bytes.length;)
    at += writeSync(handle, bytes, at, Math.min(STEP, bytes.length - at));
  closeSync(handle);
};
