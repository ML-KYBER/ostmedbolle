<?php
declare(strict_types=1);

final class CborError extends RuntimeException {}

final class CoseError extends RuntimeException {}

final class CborBytes
{
    public function __construct(public readonly string $value) {}
}

final class CborMap
{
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

function cbor_argument(string $bytes, int &$pos, int $info): int
{
    if ($info < 24) {
        return $info;
    }
    if ($info === 24) {
        return ord(cbor_take($bytes, $pos, 1));
    }
    if ($info === 25) {
        return unpack('n', cbor_take($bytes, $pos, 2))[1];
    }
    if ($info === 26) {
        return unpack('N', cbor_take($bytes, $pos, 4))[1];
    }
    if ($info === 27) {
        $wide = cbor_take($bytes, $pos, 8);
        if (ord($wide[0]) & 0x80) {
            throw new CborError('integer');
        }
        return unpack('J', $wide)[1];
    }
    if ($info === 31) {
        throw new CborError('indefinite');
    }
    throw new CborError('reserved');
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
        return match ($info) {
            20 => false,
            21 => true,
            22 => null,
            31 => throw new CborError('indefinite'),
            default => throw new CborError('simple'),
        };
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
    if ($major === 4) {
        $list = [];
        for ($i = 0; $i < $argument; $i++) {
            $list[] = cbor_read($bytes, $pos, $depthLeft - 1);
        }
        return $list;
    }
    $entries = [];
    for ($i = 0; $i < $argument; $i++) {
        $key = cbor_read($bytes, $pos, $depthLeft - 1);
        if (!is_int($key) && !(is_string($key) && preg_match('/^-?[0-9]+$/', $key) !== 1)) {
            throw new CborError('key');
        }
        if (array_key_exists($key, $entries)) {
            throw new CborError('duplicate');
        }
        $entries[$key] = cbor_read($bytes, $pos, $depthLeft - 1);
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
    $algorithm = hex2bin('301306072a8648ce3d020106082a8648ce3d030107');
    $key = openssl_pkey_get_public(cose_pem($algorithm, $point));
    if ($key === false) {
        throw new CoseError('noegle');
    }
    return $key;
}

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
    $algorithm = hex2bin('300d06092a864886f70d0101010500');
    $numbers = cose_der(0x30, cose_der_integer($modulus) . cose_der_integer($exponent));
    $key = openssl_pkey_get_public(cose_pem($algorithm, $numbers));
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
