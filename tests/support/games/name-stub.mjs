export const KEY_SHAPE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{16}$/;

/** A stand-in for api/score.php that keeps names, keys and boards as the server does. */
export const makeStub = () => {
  const stub = { names: new Map(), log: [], entries: [], count: 0, legacy: new Set() };
  const fold = n =>
    n
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[ -]/g, '')
      .replace(/[01i5]/g, c => ({ 0: 'o', 1: 'l', i: 'l', 5: 's' })[c]);
  const valid = n =>
    typeof n === 'string' &&
    [...n].length >= 3 &&
    [...n].length <= 12 &&
    /^[A-Za-z0-9ÆØÅÄÖÜÉæøåäöüé]+(?:[ -][A-Za-z0-9ÆØÅÄÖÜÉæøåäöüé]+)?$/.test(n);
  const boards = () => {
    const sorted = [...stub.entries].sort((a, b) => b.s - a.s);
    const top = sorted.map(e => ({ n: e.n, s: e.s })).slice(0, 10);
    return { day: top, all: top };
  };
  stub.fold = fold;
  stub.owned = key => [...stub.names.values()].filter(v => v.key === key).map(v => v.name);
  stub.handle = (method, body) => {
    stub.log.push({ method, body });
    if (method === 'GET') return [200, boards()];
    const ok = (data = {}) => [200, data];
    const fail = (status, error) => [status, { error }];
    switch (body.action) {
      case 'start':
        return ok({ token: `t${++stub.count}`, seed: stub.count });
      case 'chunk':
        return ok({ ok: true });
      case 'submit': {
        if (!valid(body.name)) return fail(400, 'name');
        if (!KEY_SHAPE.test(String(body.kode || ''))) return fail(400, 'kode');
        const f = fold(body.name);
        const have = stub.names.get(f);
        if (have && have.key !== body.kode) return fail(409, 'optaget');
        if (!have && stub.legacy.has(f)) stub.legacy.delete(f);
        else if (!have && stub.owned(body.kode).length >= 3) return fail(400, 'graense');
        if (!have) stub.names.set(f, { name: body.name, key: body.kode });
        const shown = stub.names.get(f).name;
        stub.entries.push({ n: shown, s: 7 });
        const rank = boards().day.findIndex(e => e.n === shown) + 1;
        return ok({ ...boards(), rank, score: 7, navn: shown });
      }
      case 'navne': {
        const own = stub.owned(body.kode);
        const med = body.med === body.kode ? [] : stub.owned(body.med);
        if (!own.length) return fail(400, 'kode');
        if (own.length + med.length > 3) return fail(400, 'graense');
        for (const name of med) stub.names.get(fold(name)).key = body.kode;
        return ok({ navne: stub.owned(body.kode) });
      }
      case 'slip': {
        const have = stub.names.get(fold(body.navn || ''));
        if (!have || have.key !== body.kode) return fail(400, 'kode');
        stub.names.delete(fold(body.navn));
        stub.entries = stub.entries.filter(e => fold(e.n) !== fold(body.navn));
        return ok({ ok: true });
      }
    }
    return fail(400, 'input');
  };
  return stub;
};
