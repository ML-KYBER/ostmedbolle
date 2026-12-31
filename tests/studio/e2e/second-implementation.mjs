import { createHash, randomBytes } from 'node:crypto';
import { attempt, check, shared, throws } from './common.mjs';

export async function readingItInNode() {
  const captured = (who, kind, size) =>
    [
      ...new Set(
        shared.record.captured
          .filter(
            item =>
              item.who === who && item.kind === kind && (!size || item.hex.length === size * 2),
          )
          .map(item => item.hex),
      ),
    ].map(hex => Buffer.from(hex, 'hex'));
  shared.prfA = captured('A', 'prf');
  shared.prfB = captured('B', 'prf');
  check(
    'capture: PRF bytes seen on both devices',
    shared.prfA.length >= 1 && shared.prfB.length >= 1,
  );
  const teamSecret = captured('A', 'random', 32).find(candidate =>
    shared.ref
      .edPublic(shared.ref.hkdf('sha256', candidate, 'bmo-studio/v1/sign-ed25519'))
      .equals(shared.buf(shared.creation.ed ?? '')),
  );
  check(
    'reference: the Ed25519 key comes from a team secret made in the page',
    Boolean(teamSecret),
  );
  shared.secretSeen = teamSecret ?? Buffer.alloc(32);
  shared.team = shared.ref.teamKeys(shared.secretSeen);
  check(
    'reference: same Ed25519 public key',
    shared.team.edPublic.equals(shared.buf(shared.creation.ed ?? '')),
  );
  check(
    'reference: same ML-DSA-87 public key',
    shared.team.mlPublic.equals(shared.buf(shared.creation.ml ?? '')),
  );
  shared.bundleA =
    attempt(() =>
      shared.ref.openSk(
        shared.ref.deviceKey(shared.prfA[0]),
        shared.passkeyA,
        shared.buf(shared.noeglerA.sk),
      ),
    ) ?? Buffer.alloc(96);
  shared.bundleB =
    attempt(() =>
      shared.ref.openSk(
        shared.ref.deviceKey(shared.prfB[0]),
        shared.passkeyB,
        shared.buf(shared.noeglerB.sk),
      ),
    ) ?? Buffer.alloc(96);
  check(
    'reference: the sk envelope opens and holds the posted public halves',
    shared.ref.bundlePublic(shared.bundleA).x.equals(shared.buf(shared.noeglerA.x)) &&
      shared.ref.bundlePublic(shared.bundleA).k.equals(shared.buf(shared.noeglerA.k)) &&
      shared.ref.bundlePublic(shared.bundleB).k.equals(shared.buf(shared.noeglerB.k)),
  );
  check(
    'reference: a changed sk byte fails',
    throws(() => {
      const box = shared.buf(shared.noeglerA.sk);
      box[60] ^= 1;
      shared.ref.openSk(shared.ref.deviceKey(shared.prfA[0]), shared.passkeyA, box);
    }),
  );
  check(
    'reference: the first device own wrap opens',
    attempt(() =>
      shared.ref.unwrap(
        shared.buf(shared.creation.hold),
        shared.bundleA,
        shared.ref.aad.hold(1, shared.passkeyA),
      ),
    )?.equals(shared.secretSeen) === true,
  );
  const grantWrap = shared.buf(shared.grantBody.pakker?.[0]?.hold ?? '');
  check(
    'reference: the browser wrap for the second device opens in Node',
    attempt(() =>
      shared.ref.unwrap(grantWrap, shared.bundleB, shared.ref.aad.hold(1, shared.passkeyB)),
    )?.equals(shared.secretSeen) === true,
  );
  check(
    'wrap: under another passkey id fails',
    throws(() =>
      shared.ref.unwrap(grantWrap, shared.bundleB, shared.ref.aad.hold(1, shared.passkeyA)),
    ),
  );
  check(
    'wrap: under another hold_nr fails',
    throws(() =>
      shared.ref.unwrap(grantWrap, shared.bundleB, shared.ref.aad.hold(2, shared.passkeyB)),
    ),
  );
  check(
    'wrap: a changed byte fails',
    throws(() => {
      const box = Buffer.from(grantWrap);
      box[700] ^= 1;
      shared.ref.unwrap(box, shared.bundleB, shared.ref.aad.hold(1, shared.passkeyB));
    }),
  );
  check(
    'reference: the browser draft opens in Node',
    JSON.stringify(
      attempt(() =>
        shared.ref.openValue(
          'kladde',
          shared.team.draftKey,
          shared.draftId,
          shared.buf(shared.saved.boks),
        ),
      ),
    ) === JSON.stringify(shared.draftValue),
  );

  shared.otherId = randomBytes(16).toString('hex');
  shared.nodeDraft = shared.ref
    .sealValue('kladde', shared.team.draftKey, shared.otherId, 1, { fra: 'node', tal: 7 })
    .toString('base64url');
}

export async function changingBytes() {
  const flips = await shared.keys(
    shared.pA,
    async (m, input) => {
      const attempt = promise =>
        promise.then(
          () => 'opened',
          () => 'refused',
        );
      const { decode, encode } = m.b64;
      const changed = (text, at, value) => {
        const box = decode(text);
        box[at] = value ?? box[at] ^ 1;
        return encode(box);
      };
      const note = await m.keys.sealNote(input.id, input.note);
      return {
        node: await m.keys.openDraft(input.otherId, input.nodeDraft),
        otherId: await attempt(m.keys.openDraft(input.otherId, input.boks)),
        flipped: await attempt(m.keys.openDraft(input.id, changed(input.boks, 40))),
        holdNr: await attempt(m.keys.openDraft(input.id, changed(input.boks, 1, 2))),
        note,
        noteBack: await m.keys.openNote(input.otherId, input.nodeNote),
        noteAsDraft: await attempt(m.keys.openDraft(input.id, note)),
      };
    },
    {
      id: shared.draftId,
      otherId: shared.otherId,
      boks: shared.saved.boks,
      nodeDraft: shared.nodeDraft,
      note: shared.noteMarker,
      nodeNote: shared.ref
        .sealValue('note', shared.team.draftKey, shared.otherId, 1, 'fra node')
        .toString('base64url'),
    },
  );
  check(
    'Node draft opens in the browser',
    JSON.stringify(flips.node) === '{"fra":"node","tal":7}',
    JSON.stringify(flips.node),
  );
  check('draft: opened under another draft id fails', flips.otherId === 'refused');
  check('draft: a changed envelope byte fails', flips.flipped === 'refused');
  check('draft: another hold_nr fails', flips.holdNr === 'refused');
  check('note: a note is not a draft', flips.noteAsDraft === 'refused');
  check(
    'note: browser note opens in Node',
    attempt(() =>
      shared.ref.openValue('note', shared.team.draftKey, shared.draftId, shared.buf(flips.note)),
    ) === shared.noteMarker,
  );
  check('note: Node note opens in the browser', flips.noteBack === 'fra node');

  shared.nodeBundle = randomBytes(96);
  shared.nodePublic = shared.ref.bundlePublic(shared.nodeBundle);
  shared.secret = randomBytes(32);
}

export async function wrappingKeys() {
  const passing = await shared.keys(
    shared.pA,
    async (m, input) => {
      const { decode, encode } = m.b64;
      const out = encode(
        await m.wrap.wrap(
          decode(input.secret),
          { x: decode(input.x), k: decode(input.k) },
          input.aad,
        ),
      );
      const back = encode(
        await m.wrap.unwrap(decode(input.envelope), decode(input.bundle), input.aad),
      );
      const other = await m.wrap
        .unwrap(decode(input.envelope), decode(input.bundle), `${input.aad}x`)
        .then(
          () => 'opened',
          () => 'refused',
        );
      return { out, back, other };
    },
    {
      secret: shared.secret.toString('base64url'),
      x: shared.nodePublic.x.toString('base64url'),
      k: shared.nodePublic.k.toString('base64url'),
      bundle: shared.nodeBundle.toString('base64url'),
      aad: shared.ref.aad.backup('studio-test.bmo'),
      envelope: shared.ref
        .wrap(shared.secret, shared.nodePublic, shared.ref.aad.backup('studio-test.bmo'))
        .toString('base64url'),
    },
  );
  check(
    'wrap: browser wrap opens in Node',
    attempt(() =>
      shared.ref.unwrap(
        shared.buf(passing.out),
        shared.nodeBundle,
        shared.ref.aad.backup('studio-test.bmo'),
      ),
    )?.equals(shared.secret) === true,
  );
  check('wrap: Node wrap opens in the browser', shared.buf(passing.back).equals(shared.secret));
  check('wrap: the browser refuses other associated data', passing.other === 'refused');

  shared.kemSeed = randomBytes(64);
  shared.mlSeedVector = Buffer.from(
    '47c1e94a1273fa43176e62328bf68d6e66a43862705a7eed3562cdac2f979e7b',
    'hex',
  );
  shared.message = 'bmo-studio/v1/udgivet\n1\n2026-12-04T00:00:00Z\n1\n00\n00';
}

export async function signingPostQuantum() {
  const pq = await shared.keys(
    shared.pA,
    async (m, input) => {
      const { decode, encode } = m.b64;
      const signer = m.keys.signers();
      const nodeSigned = await m.pq.dsaVerify(
        decode(input.mlPublic),
        input.message,
        decode(input.nodeSignature),
      );
      return {
        kem: encode(await m.pq.kemPublicKey(decode(input.kemSeed))),
        vector: encode(await m.pq.dsaPublicKey(decode(input.mlSeed))),
        key: signer.key,
        ed: encode(await signer.ed(input.message)),
        ml: encode(await signer.ml(input.message)),
        nodeSigned,
      };
    },
    {
      kemSeed: shared.kemSeed.toString('base64url'),
      mlSeed: shared.mlSeedVector.toString('base64url'),
      message: shared.message,
      mlPublic: shared.team.mlPublic.toString('base64url'),
      nodeSignature: shared.ref.dsaSign(shared.team.mlSeed, shared.message).toString('base64url'),
    },
  );
  check(
    'post-quantum: the same seed gives the same ML-KEM public key as Node',
    shared.buf(pq.kem).equals(shared.ref.kemPublic(shared.kemSeed)),
  );
  check(
    'vector: ML-DSA-87 public key from the seed in the browser',
    createHash('sha256').update(shared.buf(pq.vector)).digest('hex') ===
      '23d66017b61e3ae0e8ff37b301585211378358458750dd7a1202b4690473e80f',
  );
  const vector = shared.ref.teamKeys(Buffer.alloc(32, 9));
  check(
    'vector: draft key and seeds',
    vector.draftKey.toString('hex') ===
      '885f4328900f95412a33b459be44676c32327da0225859e142f669aa5d277866' &&
      vector.edSeed.toString('hex') ===
        'a2d55bc0c205191fb58c3726fbb6e17206695be78316c33f6a3ae5e83b2cacf2' &&
      vector.mlSeed.equals(shared.mlSeedVector),
  );
  check(
    'vector: Ed25519 public key',
    vector.edPublic.toString('base64url') === 'Yhe-ihcSUI2HlWWDvjZCwEf2GAdtOeY8985tjTettco',
  );
  check('signers: key number 1', pq.key === 1);
  check(
    'signers: Ed25519 signature verifies in Node',
    shared.ref.edVerify(shared.team.edPublic, shared.message, shared.buf(pq.ed)),
  );
  check(
    'signers: ML-DSA-87 signature verifies in Node',
    shared.buf(pq.ml).length === 4627 &&
      shared.ref.dsaVerify(shared.team.mlPublic, shared.message, shared.buf(pq.ml)),
  );
  check('post-quantum: a Node ML-DSA-87 signature verifies in the browser', pq.nodeSigned === true);

  shared.t.renew('laas-op');
  const again = await shared.call(shared.pA, 'noegler-gem', shared.noeglerA);
  check(
    'noegler-gem twice is 409 optaget',
    again.status === 409 && again.body.fejl === 'optaget',
    JSON.stringify(again),
  );
  const createAgain = await shared.call(shared.pA, 'hold-opret', shared.creation);
  check(
    'hold-opret twice is 409 optaget',
    createAgain.status === 409 && createAgain.body.fejl === 'optaget',
    JSON.stringify(createAgain),
  );
  shared.t.advance(301);
  const stale = await shared.call(shared.pA, 'hold-pak', shared.grantBody);
  check(
    'hold-pak with a stale Face ID is 403 trin',
    stale.status === 403 && stale.body.fejl === 'trin' && stale.body.handling === 'adgang',
    JSON.stringify(stale),
  );
  shared.stepped = shared.pA.evaluate(() =>
    import('/assets/js/keys/step-up.js').then(keys => keys.stepUp('adgang')),
  );
  await shared.faceId(shared.pA);
}
