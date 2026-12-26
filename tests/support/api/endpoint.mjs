import { spawnSync } from 'node:child_process';
import { createHmac, hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { serve } from '../server.mjs';

// A suite with several clocks has a server, and so an exit handler, for each.
process.setMaxListeners(30);

/** A suite that cannot run says why in one line, instead of a stack trace. */
export const needs = (command, what) => {
  if (!spawnSync(command, ['-v']).error) return;
  console.log(`FAIL ${what} is needed for this suite and was not found (${command})`);
  process.exit(1);
};

/** Speaks to one endpoint the way the page does. A header set to null is left out. */
export const createClient = (address, endpoint) => {
  const send = async (method, body, headers = {}) => {
    const all = { 'Content-Type': 'application/json', Origin: address, ...headers };
    const response = await fetch(`${address}/api/${endpoint}`, {
      method,
      headers: Object.fromEntries(Object.entries(all).filter(([, value]) => value !== null)),
      body: typeof body === 'object' ? JSON.stringify(body) : body,
    });
    const text = await response.text();
    try {
      return { status: response.status, data: JSON.parse(text) };
    } catch {
      return { status: response.status, data: text };
    }
  };
  return {
    send,
    get: () => send('GET', undefined, { 'Content-Type': null, Origin: null }),
    post: (body, headers) => send('POST', body, headers),
  };
};

const leadingZeroBits = bytes => {
  const first = bytes.findIndex(byte => byte);
  return first * 8 + Math.clz32(bytes[first]) - 24;
};

/** The proof of work: the number that gives a hash with enough zeros in front. */
export const solve = (challenge, bits) => {
  let nonce = 0;
  while (leadingZeroBits(hash('sha256', `${challenge}:${nonce}`, 'buffer')) < bits) nonce++;
  return nonce;
};

/** The code a browser makes up for itself, here one for each number. */
export const deviceCode = number => hash('sha256', String(number), 'hex');

export const isRefused = ({ status, data }, code, error) => status === code && data.error === error;

/** Reads or prepares what the server keeps in one of its databases. */
export const inDatabase = (data, name, run) => {
  const database = new DatabaseSync(path.join(data, `${name}.sqlite`), { timeout: 5000 });
  const close = () => database.close();
  let result;
  try {
    result = run(database);
  } catch (error) {
    close();
    throw error;
  }
  if (result instanceof Promise) return result.finally(close);
  close();
  return result;
};

export const rowsOf = (data, name, sql, ...values) =>
  inDatabase(data, name, database => database.prepare(sql).all(...values));

/** The code the server writes down in place of the address a request came from, here this machine. */
export const networkCode = (data, purpose, date) => {
  const secret = readFileSync(path.join(data, 'secret.key'), 'utf8').trim();
  const key = createHmac('sha256', secret).update(`${purpose}-ip|${date}`).digest();
  return createHmac('sha256', key).update('127.0.0.1').digest('hex').slice(0, 32);
};

/** A server whose clock is this many seconds ahead of the real one. */
export const serveAt = async (data, endpoint, shift, env = {}) => {
  const { address } = await serve({
    env: { BMO_DATA: data, BMO_FORSKYD: String(Math.round(shift)), ...env },
  });
  return createClient(address, endpoint);
};

/**
 * A challenge that is already old enough when it is sent: a second server, whose clock is ten
 * seconds behind, hands it out. Nothing has to wait the four seconds the server asks for.
 */
export const proofFrom = async earlier => {
  const { c, bits } = (await earlier.post({ action: 'start' })).data;
  return { c, n: solve(c, bits) };
};
