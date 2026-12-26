import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, outputTo } from './paths.js';

const HOUSES = fs
  .readdirSync(path.join(import.meta.dirname, 'house-intros'))
  .filter(file => file.endsWith('.js') && !file.startsWith('._') && file !== 'kit.js')
  .map(file => file.slice(0, -3))
  .sort();
const [only = '', out = ''] = process.argv.slice(2);
const OUT = outputTo(path.join(ASSETS, 'js', 'doors', 'scenes', 'art'), out);
const FORBIDDEN = /NaN|undefined|<text|<script|<use|style=|filter|href|url\(|clip|Gradient|<!--/;

const attributes = text =>
  Object.fromEntries(
    [...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]),
  );

const tree = svg => {
  const top = [];
  const open = [top];
  for (const [, shut, name, rest, single] of svg.matchAll(
    /<(\/?)([a-z]+)((?:\s[^<>]*?)?)(\/?)>/gi,
  )) {
    if (shut) {
      open.pop();
      continue;
    }
    const node = [name, attributes(rest)];
    open[open.length - 1].push(node);
    if (!single) {
      node.push([]);
      open.push(node[2]);
    }
  }
  if (open.length !== 1) throw new Error('unbalanced drawing');
  return top;
};

const slim = nodes =>
  nodes.map(([name, props, kids]) => {
    const kept = { ...props };
    delete kept['stroke-linecap'];
    delete kept['stroke-linejoin'];
    return kids ? [name, kept, slim(kids)] : [name, kept];
  });

const key = name => (/^[a-z]\w*$/i.test(name) ? name : `'${name}'`);

fs.mkdirSync(OUT, { recursive: true });
for (const house of HOUSES.filter(name => !only || only === name)) {
  const { default: drawings } = await import(`./house-intros/${house}.js`);
  const lines = drawings.map(([name, view, draw]) => {
    const svg = draw();
    const bad = svg.match(FORBIDDEN);
    if (bad) throw new Error(`${house} ${name}: ${bad[0]}`);
    const art = [
      view,
      [['g', { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, slim(tree(svg))]],
    ];
    return [name, `  ${key(name)}: ${JSON.stringify(art)},`];
  });
  const twice = lines.map(([name]) => name).find((name, i, all) => all.indexOf(name) !== i);
  if (twice) throw new Error(`${house}: ${twice} is drawn twice`);
  const text = `export const art = {\n${lines.map(([, line]) => line).join('\n')}\n};\n`;
  fs.writeFileSync(path.join(OUT, `${house}.js`), text);
  console.log(house, text.length, 'bytes', lines.length, 'drawings');
}
