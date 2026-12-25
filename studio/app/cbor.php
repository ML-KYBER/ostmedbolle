<?php
declare(strict_types=1);

const COSE_P256 = "\x30\x13\x06\x07\x2a\x86\x48\xce\x3d\x02\x01\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07";
const COSE_RSA = "\x30\x0d\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00";

final class CborError extends RuntimeException {}

final class CoseError extends RuntimeException {}

final class CborBytes
{
    public function __construct(public readonly string $value) {}
}

final class CborMap
{
    /** @param array<int|string, mixed> $entries */
    public function __construct(public readonly array $entries) {}
}

function cbor_decode(string $bytes, int $maxDepth = 8, int $maxBytes = 16384): mixed
{
    $pos = 0;
    $value = cbor_decode_item($bytes, $pos, $maxDepth, $maxBytes);
    if ($pos !== strlen($bytes)) {
        throw new CborError('trailing');
    }
    return $value;
}

function cbor_decode_item(string $bytes, int &$pos, int $maxDepth = 8, int $maxBytes = 16384): mixed
{
    if (strlen($bytes) > $maxBytes) {
        throw new CborError('size');
    }
    if ($pos < 0 || $pos > strlen($bytes)) {
        throw new CborError('end');
    }
    return cbor_read($bytes, $pos, $maxDepth);
}

function cbor_take(string $bytes, int &$pos, int $length): string
{
    if ($length > strlen($bytes) - $pos) {
        throw new CborError('end');
    }
    $part = substr($bytes, $pos, $length);
    $pos += $length;
    return $part;
}

function cbor_number(string $bytes): int
{
    $number = 0;
    for ($i = 0; $i < strlen($bytes); $i++) {
        $number = ($number << 8) | ord($bytes[$i]);
    }
    return $number;
}

function cbor_argument(string $bytes, int &$pos, int $info): int
{
    if ($info < 24) {
        return $info;
    }
    if ($info === 31) {
        throw new CborError('indefinite');
    }
    if ($info > 27) {
        throw new CborError('reserved');
    }
    $number = cbor_take($bytes, $pos, 1 << ($info - 24));
    if ($info === 27 && (ord($number[0]) & 0x80) !== 0) {
        throw new CborError('integer');
    }
    return cbor_number($number);
}

function cbor_read(string $bytes, int &$pos, int $depthLeft): mixed
{
    $initial = ord(cbor_take($bytes, $pos, 1));
    $major = $initial >> 5;
    $info = $initial & 0x1f;
    if ($major === 6) {
        throw new CborError('tag');
    }
    if ($major === 7) {
        return cbor_simple($info);
    }
    $argument = cbor_argument($bytes, $pos, $info);
    if ($major === 0) {
        return $argument;
    }
    if ($major === 1) {
        return -1 - $argument;
    }
    if ($major === 2) {
        return new CborBytes(cbor_take($bytes, $pos, $argument));
    }
    if ($major === 3) {
        $text = cbor_take($bytes, $pos, $argument);
        if (preg_match('//u', $text) !== 1) {
            throw new CborError('utf8');
        }
        return $text;
    }
    if ($depthLeft < 1) {
        throw new CborError('depth');
    }
    if ($argument > strlen($bytes) - $pos) {
        throw new CborError('end');
    }
    return $major === 4
        ? cbor_list($bytes, $pos, $argument, $depthLeft - 1)
        : cbor_map($bytes, $pos, $argument, $depthLeft - 1);
}

function cbor_simple(int $info): ?bool
{
    return match ($info) {
        20 => false,
        21 => true,
        22 => null,
        31 => throw new CborError('indefinite'),
        default => throw new CborError('simple'),
    };
}

/** @return list<mixed> */
function cbor_list(string $bytes, int &$pos, int $count, int $depthLeft): array
{
    $list = [];
    for ($i = 0; $i < $count; $i++) {
        $list[] = cbor_read($bytes, $pos, $depthLeft);
    }
    return $list;
}

/** A key of only digits is refused: as a PHP array key it would be the number. */
function cbor_map(string $bytes, int &$pos, int $count, int $depthLeft): CborMap
{
    $entries = [];
    for ($i = 0; $i < $count; $i++) {
        $key = cbor_read($bytes, $pos, $depthLeft);
        if (!is_int($key) && !(is_string($key) && preg_match('/^-?[0-9]+$/', $key) !== 1)) {
            throw new CborError('key');
        }
        if (array_key_exists($key, $entries)) {
            throw new CborError('duplicate');
        }
        $entries[$key] = cbor_read($bytes, $pos, $depthLeft);
    }
    return new CborMap($entries);
}

function cose_bytes(mixed $value): string
{
    if (!($value instanceof CborBytes)) {
        throw new CoseError('noegle');
    }
    return $value->value;
}

/** @return CoseKey */
function cose_key(CborMap $map): array
{
    $entries = $map->entries;
    $alg = $entries[3] ?? null;
    if (!in_array($alg, [-7, -8, -257], true)) {
        throw new CoseError('alg');
    }
    $labels = array_keys($entries);
    sort($labels);
    $kty = $entries[1] ?? null;
    if ($alg === -7) {
        if ($labels !== [-3, -2, -1, 1, 3] || $kty !== 2 || $entries[-1] !== 1) {
            throw new CoseError('noegle');
        }
        return ['alg' => -7, 'key' => cose_p256_key($entries[-2], $entries[-3])];
    }
    if ($alg === -8) {
        if ($labels !== [-2, -1, 1, 3] || $kty !== 1 || $entries[-1] !== 6) {
            throw new CoseError('noegle');
        }
        return ['alg' => -8, 'key' => cose_ed25519_key($entries[-2])];
    }
    if ($labels !== [-2, -1, 1, 3] || $kty !== 3) {
        throw new CoseError('noegle');
    }
    return ['alg' => -257, 'key' => cose_rsa_key($entries[-1], $entries[-2])];
}

function cose_p256_key(mixed $x, mixed $y): OpenSSLAsymmetricKey
{
    $point = "\x04" . cose_bytes($x) . cose_bytes($y);
    if (strlen($point) !== 65) {
        throw new CoseError('noegle');
    }
    $key = openssl_pkey_get_public(cose_pem(COSE_P256, $point));
    if ($key === false) {
        throw new CoseError('noegle');
    }
    return $key;
}

/** @return non-empty-string */
function cose_ed25519_key(mixed $x): string
{
    $key = cose_bytes($x);
    if (strlen($key) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES) {
        throw new CoseError('noegle');
    }
    try {
        sodium_crypto_sign_ed25519_pk_to_curve25519($key);
    } catch (SodiumException) {
        throw new CoseError('noegle');
    }
    return $key;
}

function cose_rsa_key(mixed $n, mixed $e): OpenSSLAsymmetricKey
{
    $modulus = ltrim(cose_bytes($n), "\0");
    $exponent = ltrim(cose_bytes($e), "\0");
    if (
        $modulus === '' ||
        (ord($modulus[strlen($modulus) - 1]) & 1) === 0 ||
        $exponent === '' ||
        $exponent === "\x01" ||
        strlen($exponent) > 4 ||
        (ord($exponent[strlen($exponent) - 1]) & 1) === 0
    ) {
        throw new CoseError('noegle');
    }
    $numbers = cose_der(0x30, cose_der_integer($modulus) . cose_der_integer($exponent));
    $key = openssl_pkey_get_public(cose_pem(COSE_RSA, $numbers));
    if ($key === false) {
        throw new CoseError('noegle');
    }
    $details = openssl_pkey_get_details($key);
    if (
        !is_array($details) ||
        $details['type'] !== OPENSSL_KEYTYPE_RSA ||
        $details['bits'] < 2048
    ) {
        throw new CoseError('noegle');
    }
    return $key;
}

function cose_pem(string $algorithm, string $publicKey): string
{
    $der = cose_der(0x30, $algorithm . cose_der(0x03, "\0" . $publicKey));
    return "-----BEGIN PUBLIC KEY-----\n" .
        chunk_split(base64_encode($der), 64, "\n") .
        "-----END PUBLIC KEY-----\n";
}

function cose_der_integer(string $magnitude): string
{
    return cose_der(0x02, ((ord($magnitude[0]) & 0x80) !== 0 ? "\0" : '') . $magnitude);
}

/** @param int<0, 255> $tag */
function cose_der(int $tag, string $content): string
{
    $length = strlen($content);
    if ($length < 0x80) {
        return chr($tag) . chr($length) . $content;
    }
    if ($length < 0x100) {
        return chr($tag) . "\x81" . chr($length) . $content;
    }
    if ($length < 0x10000) {
        return chr($tag) . "\x82" . pack('n', $length) . $content;
    }
    throw new CoseError('noegle');
}
