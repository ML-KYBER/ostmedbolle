import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const studioDir = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const outIndex = args.indexOf('--out');
const outDir = path.resolve(
  outIndex >= 0 ? (args[outIndex + 1] ?? '') : path.join(studioDir, 'dist'),
);
const problems = [];

function report(text) {
  problems.push(text);
  console.error(text);
}

if (path.dirname(outDir) !== studioDir || !/^dist(-[A-Za-z0-9]+)?$/.test(path.basename(outDir))) {
  console.error('--out must be studio/dist or studio/dist-<name>');
  process.exit(2);
}

function skipped(name) {
  return name.startsWith('._') || name === '.DS_Store';
}

function listFiles(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    if (skipped(entry.name)) continue;
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...listFiles(path.join(dir, entry.name), relative));
    else if (entry.isFile()) found.push(relative);
  }
  return found;
}

function emptyFolder(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      emptyFolder(full);
      fs.rmdirSync(full);
    } else {
      fs.unlinkSync(full);
    }
  }
}

function digest(algorithm, data, encoding = 'base64') {
  return createHash(algorithm).update(data).digest(encoding);
}

function lint(file, label) {
  const extension = path.extname(file);
  let command = null;
  if (extension === '.php') command = ['php', ['-l', file]];
  if (extension === '.js' || extension === '.mjs') command = ['node', ['--check', file]];
  if (!command) return;
  try {
    execFileSync(command[0], command[1], { stdio: 'pipe' });
  } catch (error) {
    const text = `${error.stdout ?? ''}${error.stderr ?? ''}`
      .replaceAll(`${studioDir}${path.sep}`, '')
      .trim()
      .split('\n')
      .slice(0, 4)
      .join(' | ');
    report(`lint failed: ${label}: ${text}`);
  }
}

function copyTree(from, to, files) {
  for (const relative of files) {
    const target = path.join(to, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(from, relative), target);
  }
}

const thirdParty = /^assets\/(?:vendor\/|map\/maplibre-gl)/;

function creditBoxes() {
  const lines = [];
  for (const line of fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8').split('\n')) {
    if (!(line.startsWith('<!--') && line.endsWith('-->'))) break;
    lines.push(line);
  }
  if (!lines.some(line => line.slice(4, -3).trim())) {
    report('public/index.html has no credit box at the top');
  }
  const code = lines.map(line => `/*${line.slice(4, -3)}*/`).join('\n');
  return { '.html': lines.join('\n'), '.css': code, '.js': code, '.mjs': code };
}

const publicDir = path.join(studioDir, 'public');
const appDir = path.join(studioDir, 'app');
const adminFile = path.join(studioDir, 'studio_admin.php');
const publicFiles = listFiles(publicDir);
const appFiles = listFiles(appDir);

for (const relative of publicFiles) lint(path.join(publicDir, relative), `public/${relative}`);
for (const relative of appFiles) lint(path.join(appDir, relative), `app/${relative}`);
if (fs.existsSync(adminFile)) lint(adminFile, 'studio_admin.php');

fs.mkdirSync(outDir, { recursive: true });
emptyFolder(outDir);
copyTree(publicDir, path.join(outDir, 'public'), publicFiles);
copyTree(appDir, path.join(outDir, 'app'), appFiles);
if (fs.existsSync(adminFile))
  fs.copyFileSync(adminFile, path.join(outDir, 'app', 'studio_admin.php'));

const outPublic = path.join(outDir, 'public');
const boxes = creditBoxes();
for (const relative of listFiles(outPublic)) {
  const box = boxes[path.extname(relative)];
  if (!box || thirdParty.test(relative)) continue;
  const file = path.join(outPublic, relative);
  const text = fs.readFileSync(file, 'utf8');
  const bom = text.startsWith('\ufeff') ? '\ufeff' : '';
  const body = text.slice(bom.length);
  if (!body.startsWith(box)) fs.writeFileSync(file, `${bom}${box}\n\n${body}`);
}

const hashes = {};
for (const relative of listFiles(outPublic, '')) {
  if (!relative.startsWith('assets/') || !/\.(js|mjs|css)$/.test(relative)) continue;
  hashes['/' + relative] =
    'sha384-' + digest('sha384', fs.readFileSync(path.join(outPublic, relative)));
}

const scriptHashes = Object.fromEntries(
  Object.entries(hashes).filter(([name]) => !name.endsWith('.css')),
);
const importMapText = JSON.stringify({ integrity: scriptHashes });
const importMapHash = digest('sha256', importMapText);

const indexPath = path.join(outPublic, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('>IMPORTMAP_JSON</script>')) report('index.html has no import map placeholder');
html = html.replace('IMPORTMAP_JSON', () => importMapText);
html = html.replace(
  /<(?:link rel="stylesheet" href|script (?:type="module" )?src)="(\/assets\/[^"]+)"/g,
  (tag, url) => {
    if (!hashes[url]) {
      report(`index.html points to ${url}, which does not exist`);
      return tag;
    }
    return `${tag} integrity="${hashes[url]}"`;
  },
);
fs.writeFileSync(indexPath, html);

const htaccessPath = path.join(outPublic, '.htaccess');
let htaccess = fs.readFileSync(htaccessPath, 'utf8');
if (!htaccess.includes('IMPORTMAP_HASH')) report('.htaccess has no IMPORTMAP_HASH placeholder');
htaccess = htaccess.replaceAll('IMPORTMAP_HASH', importMapHash);
fs.writeFileSync(htaccessPath, htaccess);

for (const [name, text] of [
  ['index.html', html],
  ['.htaccess', htaccess],
]) {
  const left = text.match(/IMPORTMAP_[A-Z]+|PLACEHOLDER/);
  if (left) {
    report(`placeholder left in ${name}: ${left[0]}`);
  }
}

const count = publicFiles.length + appFiles.length + (fs.existsSync(adminFile) ? 1 : 0);
console.log(
  `built ${path.relative(process.cwd(), outDir) || '.'}: ${count} files, import map sha256-${importMapHash}`,
);

const placeholderLeft = problems.some(problem => /placeholder|does not exist/.test(problem));
if (placeholderLeft || (strict && problems.length)) {
  console.error(`${problems.length} problem(s), build refused`);
  process.exit(1);
}
