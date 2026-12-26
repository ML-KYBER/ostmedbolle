import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { expectCase, libraryFiles, record, same } from './common.mjs';

const ALLOWED_CALLS = new Set([
  'array_key_exists',
  'array_keys',
  'base64_decode',
  'base64_encode',
  'chr',
  'chunk_split',
  'get_object_vars',
  'hash',
  'hash_equals',
  'hex2bin',
  'in_array',
  'is_array',
  'is_int',
  'is_string',
  'json_decode',
  'ltrim',
  'openssl_pkey_get_details',
  'openssl_pkey_get_public',
  'openssl_verify',
  'ord',
  'pack',
  'preg_match',
  'rtrim',
  'sodium_crypto_sign_ed25519_pk_to_curve25519',
  'sodium_crypto_sign_verify_detached',
  'sort',
  'strlen',
  'strtr',
  'substr',
  'unpack',
]);
const ALLOWED_CLASSES = new Set([
  'CborBytes',
  'CborError',
  'CborMap',
  'CoseError',
  'WebAuthnError',
]);

export function librarySourceCases() {
  for (const file of libraryFiles) {
    expectCase(`source of ${file}`, { fn: 'source', file }, result => {
      const source = readFileSync(join(ROOT, 'studio', 'app', file), 'utf8');
      const own = new Set(
        libraryFiles.flatMap(name =>
          [
            ...readFileSync(join(ROOT, 'studio', 'app', name), 'utf8').matchAll(
              /function (\w+)\(/g,
            ),
          ].map(match => match[1]),
        ),
      );
      const problems = [];
      for (const call of result.calls) {
        if (!ALLOWED_CALLS.has(call) && !own.has(call)) problems.push(`calls ${call}`);
      }
      for (const name of result.classes) {
        if (!ALLOWED_CLASSES.has(name)) problems.push(`makes ${name}`);
      }
      for (const flag of result.flags) problems.push(`uses ${flag}`);
      const includes = file === 'webauthn.php' ? ["require_once __DIR__ . '/cbor.php'"] : [];
      problems.push(...same('includes', JSON.stringify(result.includes), JSON.stringify(includes)));
      if (!source.startsWith('<?php\ndeclare(strict_types=1);\n')) problems.push('no strict_types');
      for (const word of ['unserialize', 'eval', 'file_', 'fopen', 'curl', 'socket', 'stream_']) {
        if (source.includes(word)) problems.push(`mentions ${word}`);
      }
      return problems;
    });
  }

  for (const file of libraryFiles) {
    const lint = spawnSync('php', ['-l', join(ROOT, 'studio', 'app', file)], { encoding: 'utf8' });
    record(`php -l ${file}`, lint.status === 0 ? [] : [lint.stdout + lint.stderr]);
  }
}
