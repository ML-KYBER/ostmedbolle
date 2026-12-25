import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './files.mjs';

const fromSettings = () => {
  const settings = path.join(ROOT, '.env');
  if (existsSync(settings)) process.loadEnvFile(settings);
  return (process.env.NEVER_PUBLISH ?? '').split(',').map(word => word.trim().toLowerCase());
};

const NEVER = fromSettings().filter(Boolean);

/** Stops a release that would tell visitors something they should not know, such as who hosts the site. */
export const refuseWords = (file, text) => {
  const lower = text.toLowerCase();
  const found = NEVER.find(word => lower.includes(word));
  if (found) throw new Error(`${file} holds a word that NEVER_PUBLISH in .env keeps back`);
};
