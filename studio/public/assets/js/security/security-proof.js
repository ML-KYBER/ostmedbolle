import { h } from '../core/dom.js';
import { chainCode } from './log-lines.js';
import { inclusionPath, leafHash } from '../keys/merkle.js';

const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const fromHex = text => Uint8Array.from(text.match(/../g) ?? [], pair => parseInt(pair, 16));

async function pairHash(left, right) {
  const joined = new Uint8Array(1 + left.length + right.length);
  joined.set([1]);
  joined.set(left, 1);
  joined.set(right, 1 + left.length);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', joined));
}

export async function proveLeaf(file, index) {
  const hashes = file.hash.map(fromHex);
  const leaf = await leafHash(file.blade[index]);
  let node = leaf;
  const steps = [];
  for (const { side, hash } of await inclusionPath(hashes, index)) {
    node = side === 'right' ? await pairHash(node, hash) : await pairHash(hash, node);
    steps.push({ side, sibling: hex(hash), result: hex(node) });
  }
  return { leaf: hex(leaf), steps, root: hex(node), matches: hex(node) === file.rod };
}

function placesOf(file) {
  const places = [];
  file.blade.forEach((text, index) => {
    try {
      const place = JSON.parse(text);
      if (typeof place?.navn === 'string')
        places.push({ index, slug: place.slug, navn: place.navn, by: place.by });
    } catch {}
  });
  const taken = new Map();
  for (const place of places) taken.set(place.navn, (taken.get(place.navn) ?? 0) + 1);
  return places.map(place => ({
    ...place,
    label: taken.get(place.navn) > 1 && place.by ? `${place.navn}, ${place.by}` : place.navn,
  }));
}

function steps(proof) {
  return h(
    'ol.vej',
    proof.steps.map(step =>
      h(
        'li',
        `Lagt sammen med naboen til ${step.side === 'right' ? 'højre' : 'venstre'}, `,
        h('code', chainCode(step.sibling.slice(0, 12))),
        ', giver ',
        h('code', chainCode(step.result.slice(0, 12))),
      ),
    ),
  );
}

export function proofCard(query = {}) {
  const answer = h('div.bevis-svar', { role: 'status' });
  const input = h('input', {
    type: 'text',
    list: 'bevis-steder',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: 'Skriv navnet på et sted',
  });
  const options = h('datalist#bevis-steder');
  const button = h('button.btn.lille.ost', { type: 'button', disabled: true }, 'Vis beviset');
  const form = h('div.bevis-form', h('label.felt', h('span', 'Sted'), input), button);
  const note = h('p.sub');
  const card = h(
    'div.kort.bevis',
    h('div.kort-hoved', h('h2', 'Bevis for et sted')),
    note,
    form,
    answer,
  );
  let current = null;
  let places = [];

  async function show() {
    const wanted = input.value.trim().toLowerCase();
    const place = places.find(item => item.label.toLowerCase() === wanted);
    answer.replaceChildren();
    if (!place) {
      answer.append(h('p.besked', 'Vælg et sted fra listen.'));
      return;
    }
    const proof = await proveLeaf(current, place.index);
    answer.replaceChildren(
      h('p', h('b', place.label), ' sidder i udgivelse ', String(current.nr), '.'),
      h('p.sub', 'Stedets fingeraftryk, regnet ud lige nu i din browser:'),
      h('code.hel-kode', proof.leaf),
      h('p.sub', 'Sådan klatrer det op til roden, sammen med naboerne i træet:'),
      steps(proof),
      h('p.sub', 'Roden, som den er underskrevet med Ed25519 og ML-DSA-87:'),
      h('code.hel-kode', current.rod),
      h(
        'p.dom',
        h(`span.tag.${proof.matches ? 'groen' : 'roed'}`, proof.matches ? 'Passer' : 'Passer ikke'),
        proof.matches
          ? 'Regnestykket giver præcis den underskrevne rod. Stedet er med.'
          : 'Regnestykket giver en anden rod. Stedet passer ikke til underskriften.',
      ),
    );
  }

  const run = () => {
    show().catch(() => {
      answer.replaceChildren(h('p.besked', 'Beviset kunne ikke regnes ud. Prøv igen.'));
    });
  };
  button.addEventListener('click', run);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !button.disabled) run();
  });

  function load(file) {
    current = file;
    answer.replaceChildren();
    places = file ? placesOf(file) : [];
    options.replaceChildren(...places.map(place => h('option', { value: place.label })));
    const ready = places.length > 0;
    form.hidden = !ready;
    button.disabled = !ready;
    note.textContent = ready
      ? 'Vælg et sted, og se, at det sidder i den underskrevne udgivelse. Browseren regner det selv ud.'
      : 'Beviset kan vises, når der er en udgivelse, og alle tjek af den er grønne.';
    const wanted = places.find(place => place.slug === query.sted);
    if (wanted) {
      input.value = wanted.label;
      run();
    }
  }

  card.append(options);
  load(null);
  return { card, load };
}
