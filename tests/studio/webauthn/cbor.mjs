import { b64u } from '../../support/studio/authenticator.mjs';
import { expectCase } from './common.mjs';

const cborVectors = [
  ['00', '0'],
  ['17', '23'],
  ['1818', '24'],
  ['1903e8', '1000'],
  ['1a000f4240', '1000000'],
  ['1b000000e8d4a51000', '1000000000000'],
  ['1b7fffffffffffffff', '9223372036854775807'],
  ['1bffffffffffffffff', 'integer'],
  ['20', '-1'],
  ['3903e7', '-1000'],
  ['3b7fffffffffffffff', '-9223372036854775808'],
  ['3b8000000000000000', 'integer'],
  ['40', "h''"],
  ['4401020304', "h'01020304'"],
  ['60', '""'],
  ['6449455446', '"IETF"'],
  ['62c3bc', '"ü"'],
  ['80', '[]'],
  ['8301820203820405', '[1, [2, 3], [4, 5]]'],
  ['a0', '{}'],
  ['a201020304', '{1: 2, 3: 4}'],
  ['a220012102', '{-1: 1, -2: 2}'],
  ['a26161016162820203', '{"a": 1, "b": [2, 3]}'],
  ['f4', 'false'],
  ['f5', 'true'],
  ['f6', 'null'],
  ['f7', 'simple'],
  ['f0', 'simple'],
  ['f820', 'simple'],
  ['f93c00', 'simple'],
  ['fa47c35000', 'simple'],
  ['fb3ff199999999999a', 'simple'],
  ['c074323031332d30332d32315432303a30343a30305a', 'tag'],
  ['d8184100', 'tag'],
  ['5f42010243030405ff', 'indefinite'],
  ['7f657374726561646d696e67ff', 'indefinite'],
  ['9fff', 'indefinite'],
  ['bfff', 'indefinite'],
  ['ff', 'indefinite'],
  ['1c', 'reserved'],
  ['5d', 'reserved'],
  ['a201010102', 'duplicate'],
  ['a2616101616102', 'duplicate'],
  ['a1613101', 'key'],
  ['a1622d3101', 'key'],
  ['a1410001', 'key'],
  ['a1f401', 'key'],
  ['a18001', 'key'],
  ['62c328', 'utf8'],
  ['61ff', 'utf8'],
  ['4401', 'end'],
  ['', 'end'],
  ['830102', 'end'],
  ['9affffffff', 'end'],
  ['a101', 'end'],
  ['0000', 'trailing'],
  ['8181818181818180', '[[[[[[[[]]]]]]]]'],
  ['818181818181818180', 'depth'],
  ['a101a101a101a101a101a101a101a10101', '{1: {1: {1: {1: {1: {1: {1: {1: 1}}}}}}}}'],
  ['a101a101a101a101a101a101a101a101a10101', 'depth'],
];

export function cborCases() {
  for (const [hex, expected] of cborVectors) {
    expectCase(
      `cbor ${hex || '(empty)'}`,
      { fn: 'cbor', bytes: b64u(Buffer.from(hex, 'hex')) },
      expected,
    );
  }
  expectCase(
    'cbor of 16384 bytes passes',
    { fn: 'cbor', bytes: b64u(Buffer.concat([Buffer.from('593ffd', 'hex'), Buffer.alloc(16381)])) },
    result => (result.diagnostic.length === 16381 * 2 + 3 ? [] : ['wrong length']),
  );
  expectCase(
    'cbor of 16385 bytes is too long',
    {
      fn: 'cbor',
      bytes: b64u(Buffer.concat([Buffer.from('594002', 'hex'), Buffer.alloc(16386 - 4)])),
    },
    'size',
  );
}
