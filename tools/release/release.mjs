import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildStudio } from '../../studio/build.mjs';
import { checkSite } from './addresses.mjs';
import { buildSite } from './build.mjs';
import { ROOT, filesIn } from './files.mjs';

const USAGE = 'node tools/release/release.mjs site|studio [--go]';
// A name in ~/.ssh/config.
const SERVER = 'ostmedbolle';
const STUDIO = 'https://studio.ostmedbolle.dk';

const checkStudio = () => {
  const suite = path.join(ROOT, 'tests/studio/headers.test.mjs');
  const { status } = spawnSync('node', [suite, STUDIO], { stdio: 'inherit' });
  return status === 0 ? [] : [`${STUDIO}: see the checks above`];
};

const TARGETS = {
  site: { build: buildSite, folders: [['', 'public_html']], check: checkSite },
  studio: {
    build: buildStudio,
    folders: [
      ['app', 'studio-app'],
      ['public', 'studio'],
    ],
    check: checkStudio,
  },
};

const run = (command, args) =>
  execFileSync(command, args, { encoding: 'utf8', maxBuffer: 2 ** 26 })
    .split('\n')
    .filter(Boolean);

const rsync = (from, to, ...options) =>
  run('rsync', [
    '-rlp',
    '--checksum',
    '--out-format=%i %n',
    ...options,
    `${from}/`,
    `${SERVER}:${to}/`,
  ]);

const compare = (from, to) => {
  const lines = rsync(from, to, '--dry-run').filter(line => /^[<>]f/.test(line));
  const there = run('ssh', [SERVER, `cd ${to} && find . -type f | cut -c3-`]);
  const here = new Set(filesIn(from));
  console.log(`\n${to}: ${lines.length} files to send`);
  for (const line of lines)
    console.log(`  ${/^.f\+/.test(line) ? 'new    ' : 'changed'} ${line.replace(/^\S+ /, '')}`);
  const left = there.filter(file => !here.has(file)).sort();
  console.log(`${to}: ${left.length} files only on the server, which a release leaves alone`);
  for (const file of left) console.log(`  ${file}`);
};

const send = (from, to, time) => {
  const keep = ['--backup', `--backup-dir=../rollback/${time}/${to}`];
  // Pages and endpoints last: neither may ask for a file that has not arrived.
  const parts = ['--include=/api/lib/*.php', '--exclude=*.php'];
  rsync(from, to, ...keep, ...parts, '--exclude=*.html', '--exclude=.htaccess');
  rsync(from, to, ...keep);
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { go: { type: 'boolean', default: false } },
});
const target = TARGETS[positionals[0]];
if (!target) {
  console.error(USAGE);
  process.exit(2);
}

const folder = mkdtempSync(path.join(tmpdir(), 'release-'));
process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
const files = target.build(folder);
for (const [part, to] of target.folders) compare(path.join(folder, part), to);

if (!values.go) {
  console.log('\nNothing is sent. Add --go to send it.');
  process.exit(0);
}

const time = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
for (const [part, to] of target.folders) send(path.join(folder, part), to, time);
console.log(`\nSent. What it replaced lies in ~/rollback/${time} on the server.`);

const wrong = await target.check(folder, files);
for (const line of wrong) console.error(line);
console.log(
  wrong.length
    ? 'Not everything answers as it should. docs/deployment.md says how to take the release back.'
    : 'Every address answers as it should.',
);
process.exit(wrong.length ? 1 : 0);
