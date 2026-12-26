import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';
import { ROOT, SITE } from './paths.mjs';

const OWN = '{*.js,{site,studio,tools,tests}/**/*.{js,mjs}}';
const NOT_OWN = /\/(three|lib|vendor|dist[\w-]*|\.cache)\/|maplibre-gl/;

const visit = (node, act) => {
  if (Array.isArray(node)) node.forEach(child => visit(child, act));
  if (typeof node?.type !== 'string') return;
  act(node);
  for (const [key, child] of Object.entries(node))
    // The name after a dot and the name of a field say nothing about what a module reaches for.
    if (node.computed || (key !== 'property' && key !== 'key')) visit(child, act);
};

const namesIn = pattern => {
  const names = [];
  visit(pattern, ({ type, name }) => type === 'Identifier' && names.push(name));
  return names;
};

const declaredIn = ({ declaration, specifiers }) => {
  if (!declaration) return specifiers.map(({ exported }) => exported.name);
  if (declaration.id) return [declaration.id.name];
  return declaration.declarations.flatMap(({ id }) => namesIn(id));
};

/** The fields of an object that is written out, or null when they are put in later. */
const fieldsOf = value => {
  if (value?.type !== 'ObjectExpression' || !value.properties.length) return null;
  if (value.properties.some(({ type, computed }) => type === 'SpreadElement' || computed))
    return null;
  return value.properties.map(({ key }) => key.name ?? key.value);
};

const asked = ({ type, imported, local }) => {
  if (type === 'ImportNamespaceSpecifier') return '*';
  return type === 'ImportDefaultSpecifier' ? 'default' : (imported ?? local).name;
};

const pathFrom = (file, address) => {
  if (address.startsWith('/')) return path.relative(ROOT, path.join(SITE, address));
  return address.startsWith('.') ? path.join(path.dirname(file), address) : null;
};

const READ = {
  ImportDeclaration: ({ source, specifiers }, { imports }) =>
    imports.push({
      address: source.value,
      names: specifiers.map(asked),
      locals: specifiers.map(({ local }) => local.name),
    }),
  ExportNamedDeclaration: (node, { imports, exports, objects }) => {
    exports.push(...declaredIn(node));
    for (const { id, init } of node.declaration?.declarations ?? [])
      if (fieldsOf(init)) objects.set(id.name, fieldsOf(init));
    if (node.source)
      imports.push({ address: node.source.value, names: node.specifiers.map(asked) });
  },
  ExportAllDeclaration: ({ source }, { imports }) =>
    imports.push({ address: source.value, names: ['*'], all: true }),
  ExportDefaultDeclaration: (node, { exports }) => exports.push('default'),
  // A star stands for each part of the address that is worked out while the page runs.
  ImportExpression: ({ source: { value, quasis } }, { later }) =>
    later.push({ address: value ?? quasis?.map(part => part.value.cooked).join('*') ?? '' }),
  MemberExpression: ({ object, property, computed }, { reads }) => {
    if (object.type === 'Identifier' && !computed) reads.push([object.name, property.name]);
  },
  VariableDeclarator: ({ id, init }, { reads }) => {
    if (id.type !== 'ObjectPattern' || init?.type !== 'Identifier') return;
    for (const { key } of id.properties) if (key?.name) reads.push([init.name, key.name]);
  },
  Identifier: ({ name }, { names }) => names.add(name),
};

const readModule = file => {
  const text = readFileSync(path.join(ROOT, file), 'utf8');
  const module = {
    file,
    text,
    imports: [],
    later: [],
    exports: [],
    objects: new Map(),
    reads: [],
    names: new Set(),
  };
  const tree = parse(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
  visit(tree, node => READ[node.type]?.(node, module));
  for (const entry of [...module.imports, ...module.later])
    entry.to = pathFrom(file, entry.address.split('?')[0]);
  return module;
};

/** Every module of our own by its path: what it imports and exports, and what it reads and names. */
export const readModules = () => {
  const files = globSync(OWN, { cwd: ROOT }).filter(file => !NOT_OWN.test(file));
  return new Map(files.sort().map(file => [file, readModule(file)]));
};
