import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { withoutComments } from './comments.mjs';
import { creditOf, withCredit } from './credit.mjs';
import { ROOT, copyFolder, filesIn, rewrite } from './files.mjs';
import { nameModules } from './modules.mjs';
import { withHashes } from './policy.mjs';
import { joinStylesheets } from './stylesheets.mjs';
import { refuseWords } from './words.mjs';

const BY_OTHERS = /^(assets\/three|kort\/lib)\//;
const READ_BY_VISITORS = new Set(['.html', '.css', '.js', '.txt', '.svg', '.webmanifest']);

/** Makes the copy of the site that goes to the server, and says which files are in it. */
export const buildSite = out => {
  copyFolder(path.join(ROOT, 'site'), out);
  joinStylesheets(out);
  nameModules(out);
  const files = filesIn(out);
  const read = file => readFileSync(path.join(out, file), 'utf8');
  const endpoints = files.filter(file => file.endsWith('.php'));
  execFileSync('php', ['-l', ...endpoints], { cwd: out, stdio: ['ignore', 'ignore', 'inherit'] });

  const boxes = creditOf(read('index.html'));
  for (const file of files) {
    const type = path.extname(file);
    if (BY_OTHERS.test(file)) continue;
    if (READ_BY_VISITORS.has(type)) refuseWords(file, read(file));
    if (!boxes[type]) continue;
    rewrite(path.join(out, file), text => withCredit(withoutComments[type](text), boxes[type]));
  }

  const pages = files.filter(file => file.endsWith('.html')).map(read);
  rewrite(path.join(out, '.htaccess'), text => withHashes(text, pages));
  return files;
};
