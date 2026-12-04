import { h, icon } from './dom.js';
import { ApiError } from './api-client.js';
import { clock } from './format.js';
import { notify } from './shell.js';
import { commit, failureText } from './places.js';

const ADDRESS = /^https:\/\/[A-Za-z0-9][A-Za-z0-9._~:/?#[\]@!$&()*+,;=%-]*$/;

const INSTAGRAM =
  /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/(p|reel)\/([A-Za-z0-9_-]{5,30})(?:[/?#].*)?$/i;

const ZONE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen' });

export const tomorrow = () => ZONE.format(new Date(Date.now() + 86400000));

export const comma = value =>
  value === null || value === undefined ? '' : String(value).replace('.', ',');

export function readText(message, max, optional = false) {
  return text => {
    const value = text.trim();
    if (optional && value === '') return null;
    const length = [...value].length;
    if (length < 1 || length > max) throw new Error(message);
    return value;
  };
}

export function readNumber(message, min, max, places, optional = false) {
  return text => {
    const clean = text.trim().replace(',', '.');
    if (optional && clean === '') return null;
    const value = /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : Number.NaN;
    const scaled = value * 10 ** places;
    const fine = optional ? Math.abs(scaled - Math.round(scaled)) < 1e-6 : true;
    if (!Number.isFinite(value) || value < min || value > max || !fine) throw new Error(message);
    return optional ? Math.round(scaled) / 10 ** places : Number(value.toFixed(places));
  };
}

export function readAddress(text) {
  let value = text.trim();
  if (value === '') return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
  if (value.length > 200 || !ADDRESS.test(value)) {
    throw new Error('Adressen skal være en https-adresse, fx https://eksempel.dk.');
  }
  return value;
}

export function readLink(text) {
  const value = text.trim();
  if (value === '') return null;
  const found = INSTAGRAM.exec(value);
  if (!found) throw new Error('Det skal være et link til et opslag eller en reel på Instagram.');
  return `https://www.instagram.com/${found[1].toLowerCase()}/${found[2]}/`;
}

export function readDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text < '2015-01-01' || text > tomorrow()) {
    throw new Error('Vælg en dato fra 1. januar 2015 til i morgen.');
  }
  return text;
}

export function enqueue(ctx, task) {
  const run = async () => {
    try {
      const done = await task();
      if (done && ctx.alive) {
        ctx.stamp.replaceChildren(
          h('span.ok.mini', icon('tjek')),
          `Gemt ${clock(Date.now() / 1000)}`,
        );
        paintAll(ctx);
      }
      return done;
    } catch (error) {
      if (ctx.alive) await failure(ctx, error);
      return false;
    }
  };
  ctx.queue = ctx.queue.then(run);
  return ctx.queue;
}

async function failure(ctx, error) {
  if (error instanceof ApiError && error.status === 409) {
    notify('Det er ændret af en anden, mens du skrev. Det nyeste er hentet.');
    await ctx.reload();
    return;
  }
  notify(failureText(error));
}

export function paintAll(ctx) {
  for (const fn of ctx.painters) fn();
  for (const field of ctx.fields) field.sync();
}

export function save(ctx, patch, text) {
  return enqueue(ctx, async () => {
    const body = { sted: { id: ctx.place.id, rev: ctx.place.rev, ...patch } };
    const reply = await commit('sted-gem', body, `${text} gemt`, () => ctx.reload());
    ctx.place = { ...reply.sted, besog: ctx.place.besog };
    return true;
  });
}

export function saveVisit(ctx, visit, patch, text) {
  return enqueue(ctx, async () => {
    const body = { sted: ctx.place.id, besoeg: { id: visit.id, rev: visit.rev, ...patch } };
    const reply = await commit('besoeg-gem', body, `${text} gemt`, () => ctx.reload());
    Object.assign(visit, reply.besoeg);
    return true;
  });
}

export function field(ctx, { label, value, read, store, show = comma, attrs = {}, live }) {
  const input = h('input', { type: 'text', autocomplete: 'off', 'aria-label': label, ...attrs });
  const message = h('small.fejl', { role: 'alert', hidden: true });
  const flag = text => {
    message.textContent = text;
    message.hidden = text === '';
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  const sync = () => {
    if (document.activeElement !== input) input.value = show(value());
  };
  input.value = show(value());
  input.addEventListener('input', () => live?.(input.value));
  input.addEventListener('change', async () => {
    let parsed;
    try {
      parsed = read(input.value);
    } catch (error) {
      flag(error.message);
      return;
    }
    flag('');
    live?.(null);
    if (parsed !== value()) {
      if (!(await store(parsed))) input.value = show(value());
    }
    input.value = show(value());
  });
  ctx.fields.push({ sync });
  return h('label.felt', h('span', label), input, message);
}
