import { el } from '../cards/dom.js';

const NAMES = ['--hoej', '--lav', '--rude', '--lys', '--fjernt', '--fjernt-lys', '--fjernt-dyb'];

/** The colours the quay's stylesheet gives its sky and drawings, by day or night, asleep or awake. */
export const paintsOf = ({ night, awake }) => {
  const names = ['kaj', night ? 'nat' : '', awake ? 'vaagen' : 'sover'];
  const rule = el('div', { class: names.filter(Boolean).join(' '), hidden: true });
  document.body.append(rule);
  const style = getComputedStyle(rule);
  const paints = new Map(NAMES.map(name => [name, style.getPropertyValue(name).trim()]));
  rule.remove();
  return paints;
};
