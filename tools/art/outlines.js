import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './paths.js';

export const outlines = jobs =>
  JSON.parse(
    execFileSync('python3', [path.join(import.meta.dirname, 'lettering.py')], {
      input: JSON.stringify(jobs),
      cwd: ROOT,
    }),
  );
