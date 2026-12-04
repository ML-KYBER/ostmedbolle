import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const build = path.resolve(root, process.env.STUDIO_BUILD ?? 'studio/dist');
let ok = 0;
let fail = 0;

function check(name, condition, detail) {
  if (condition) {
    ok += 1;
    return;
  }
  fail += 1;
  console.log(`FAIL ${name}${detail === undefined ? '' : `: ${String(detail).slice(0, 300)}`}`);
}

const VECTORS = [
  [[], 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  [['a'], '022a6979e6dab7aa5ae4c3e5e45f7e977112a7e63593820dbec1ec738a24f93c'],
  [['a', 'b'], 'b137985ff484fb600db93107c77b0365c80d78f5b429ded0fd97361d077999eb'],
  [['a', 'b', 'c'], '36642e73c2540ab121e3a6bf9545b0a24982cd830eb13d3cd19de3ce6c021ec1'],
  [['a', 'b', 'c', 'd', 'e'], 'fe14a5426fbd70c0fa73f52342afed0da0bd23c4838662ccf6b88a3070ead97b'],
  [
    Array.from({ length: 7 }, (_, index) => `blad-${index}`),
    '9269b9d2eb99e58d8f20533e3d7d76596774936dc47dc6116ef12febddc9933c',
  ],
  [['{"navn":"Brød & Æble"}'], '4a33006ddc0e03ee057e73685b95d7640ccc90fcb4386601a28f4282ad3c7c75'],
];

const hex = bytes => Buffer.from(bytes).toString('hex');
const sha = (...parts) => createHash('sha256').update(Buffer.concat(parts)).digest();

function referenceRoot(leaves) {
  const hashes = leaves.map(leaf => sha(Buffer.of(0), Buffer.from(leaf, 'utf8')));
  const walk = list => {
    if (list.length === 0) return sha();
    if (list.length === 1) return list[0];
    let size = 1;
    while (size * 2 < list.length) size *= 2;
    return sha(Buffer.of(1), walk(list.slice(0, size)), walk(list.slice(size)));
  };
  return hex(walk(hashes));
}

function php(code, input) {
  const run = spawnSync('php', ['-r', `require getenv('MERKLE_PHP'); ${code}`], {
    encoding: 'utf8',
    input,
    env: { ...process.env, MERKLE_PHP: path.join(build, 'app/merkle.php') },
    maxBuffer: 16 * 1024 * 1024,
  });
  try {
    return JSON.parse(run.stdout);
  } catch {
    return { phpFejl: (run.stderr || run.stdout).slice(0, 300) };
  }
}

const jsFile = path.join(build, 'public/assets/js/merkle.js');
if (!fs.existsSync(jsFile) || !fs.existsSync(path.join(build, 'app/merkle.php'))) {
  console.log(`no build in ${build}`);
  console.log('ok 0, fail 1');
  process.exit(1);
}
const { leafHash, treeRoot, inclusionPath } = await import(pathToFileURL(jsFile).href);

const rootOf = async leaves => hex(await treeRoot(await Promise.all(leaves.map(leafHash))));

for (const [leaves, expected] of VECTORS) {
  const label = JSON.stringify(leaves).slice(0, 40);
  check(`reference: ${label}`, referenceRoot(leaves) === expected, referenceRoot(leaves));
  const js = await rootOf(leaves);
  check(`js: ${label}`, js === expected, js);
}

const phpRoots = php(
  `$sets = json_decode(stream_get_contents(STDIN), true);
   echo json_encode(array_map(fn ($leaves) => bin2hex(merkle_root(array_map('merkle_leaf_hash', $leaves))), $sets));`,
  JSON.stringify(VECTORS.map(([leaves]) => leaves)),
);
VECTORS.forEach(([leaves, expected], index) => {
  const label = JSON.stringify(leaves).slice(0, 40);
  check(
    `php: ${label}`,
    Array.isArray(phpRoots) && phpRoots[index] === expected,
    JSON.stringify(phpRoots),
  );
});

const leafPhp = php(`echo json_encode(bin2hex(merkle_leaf_hash('{"navn":"Brød & Æble"}')));`);
const leafJs = hex(await leafHash('{"navn":"Brød & Æble"}'));
check('leaf hash: PHP equals JS for UTF-8 text', leafPhp === leafJs, `${leafPhp} ${leafJs}`);
check(
  'leaf hash: SHA-256 of 0x00 and the bytes',
  leafJs === hex(sha(Buffer.of(0), Buffer.from('{"navn":"Brød & Æble"}'))),
);

const many = Array.from({ length: 119 }, (_, index) =>
  JSON.stringify({ navn: `Sted ${index}`, slug: `sted-${index}`, besog: [{ bmo: index % 7 }] }),
);
const manyHashes = await Promise.all(many.map(leafHash));
const manyRoot = await treeRoot(manyHashes);
check('119 leaves: JS equals the reference', hex(manyRoot) === referenceRoot(many));
const manyPhp = php(
  `echo json_encode(bin2hex(merkle_root(array_map('merkle_leaf_hash', json_decode(stream_get_contents(STDIN), true)))));`,
  JSON.stringify(many),
);
check('119 leaves: PHP equals JS', manyPhp === hex(manyRoot), manyPhp);

async function proves(leaf, path, rootHash) {
  let hash = await leafHash(leaf);
  for (const step of path) {
    const pair = step.side === 'left' ? [step.hash, hash] : [hash, step.hash];
    hash = new Uint8Array(sha(Buffer.of(1), Buffer.from(pair[0]), Buffer.from(pair[1])));
  }
  return hex(hash) === hex(rootHash);
}

let proven = 0;
let shortest = Infinity;
let longest = 0;
for (let index = 0; index < many.length; index += 1) {
  const path = await inclusionPath(manyHashes, index);
  shortest = Math.min(shortest, path.length);
  longest = Math.max(longest, path.length);
  if (await proves(many[index], path, manyRoot)) proven += 1;
}
check('inclusionPath: proves every leaf of a 119-leaf tree', proven === 119, proven);
check(
  'inclusionPath: path lengths 5 to 7 for 119 leaves',
  shortest === 5 && longest === 7,
  `${shortest} ${longest}`,
);
const wrongPath = await inclusionPath(manyHashes, 5);
check(
  'inclusionPath: a path does not prove another leaf',
  !(await proves(many[6], wrongPath, manyRoot)),
);
const tampered = many[5].replace('Sted 5', 'Sted 6');
check(
  'inclusionPath: a changed leaf fails its own path',
  !(await proves(tampered, wrongPath, manyRoot)),
);
check(
  'inclusionPath: one leaf has an empty path',
  (await inclusionPath([manyHashes[0]], 0)).length === 0,
);
for (const size of [2, 3, 5, 7, 8, 9, 64, 65]) {
  const leaves = many.slice(0, size);
  const hashes = manyHashes.slice(0, size);
  const rootHash = await treeRoot(hashes);
  let good = 0;
  for (let index = 0; index < size; index += 1) {
    if (await proves(leaves[index], await inclusionPath(hashes, index), rootHash)) good += 1;
  }
  check(`inclusionPath: every leaf of ${size}`, good === size, good);
}
const refuses = async fn => {
  try {
    await fn();
    return false;
  } catch {
    return true;
  }
};
check(
  'inclusionPath: refuses an index outside the tree',
  await refuses(() => inclusionPath(manyHashes, 119)),
);
check('treeRoot: refuses a short hash', await refuses(() => treeRoot([new Uint8Array(31)])));
const phpShort = php(
  `try { merkle_root(['x']); echo json_encode('nej'); } catch (InvalidArgumentException) { echo json_encode('afvist'); }`,
);
check('merkle_root: refuses a short hash', phpShort === 'afvist', phpShort);

console.log(`ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
