<?php
declare(strict_types=1);

const LOOKUP_PURPOSES = ['kid', 'kode', 'udfordring', 'session', 'haandtag', 'slug'];

function keys_dir(): string
{
    return data_dir() . '/noegler';
}

/** @return array<int<1, 255>, string> by version */
function read_master_keys(): array
{
    $keys = [];
    foreach (scandir(keys_dir()) ?: [] as $name) {
        if (!preg_match('/^master-([1-9][0-9]{0,2})\.key$/D', $name, $match)) {
            continue;
        }
        $version = (int) $match[1];
        if ($version < 1 || $version > 255) {
            continue;
        }
        $hex = trim((string) file_get_contents(keys_dir() . '/' . $name));
        if (!preg_match('/^[0-9a-f]{64}$/D', $hex)) {
            throw new RuntimeException('the key file ' . $name . ' does not hold 64 hex digits');
        }
        $keys[$version] = sodium_hex2bin($hex);
    }
    ksort($keys);
    return $keys;
}

function write_key_file(string $path, string $key): void
{
    $dir = keys_dir();
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('the folder for the keys cannot be made');
    }
    chmod($dir, 0700);
    $temp = $dir . '/.ny-' . bin2hex(random_bytes(8));
    if (
        file_put_contents($temp, bin2hex($key), LOCK_EX) !== 64 ||
        !chmod($temp, 0600) ||
        !rename($temp, $path)
    ) {
        @unlink($temp);
        throw new RuntimeException('the key file cannot be written');
    }
}

/**
 * @param array<int<1, 255>, string>|null $replace an empty list reads the files again
 * @return array<int<1, 255>, string> by version
 */
function master_keys(?array $replace = null): array
{
    static $keys = null;
    if ($replace !== null) {
        $keys = $replace === [] ? null : $replace;
    }
    if ($keys === null) {
        data_dir_ready();
        $found = is_dir(keys_dir()) ? read_master_keys() : [];
        if ($found === []) {
            $found = setup_lock(static function (): array {
                $existing = is_dir(keys_dir()) ? read_master_keys() : [];
                if ($existing === []) {
                    write_key_file(keys_dir() . '/master-1.key', random_bytes(32));
                    $existing = read_master_keys();
                }
                return $existing;
            });
        }
        $keys = $found;
    }
    return $keys;
}

/** Whoever asks next reads the key files again. */
function forget_master_keys(): void
{
    master_keys([]);
}

/**
 * The version in use. 0 forgets it.
 *
 * @param int<0, 255>|null $version
 * @return int<1, 255>|null
 */
function key_slot(?int $version = null): ?int
{
    static $current = null;
    if ($version !== null) {
        $current = $version === 0 ? null : $version;
    }
    return $current;
}

/**
 * The version that is being replaced, while a rotation runs. 0 forgets it.
 *
 * @param int<0, 255>|null $version
 * @return int<1, 255>|null
 */
function key_previous(?int $version = null): ?int
{
    static $previous = null;
    if ($version !== null) {
        $previous = $version === 0 ? null : $version;
    }
    return $previous;
}

/** Whoever asks next finds the version in use in the database. */
function forget_key_versions(): void
{
    key_previous(0);
    key_slot(0);
}

/** @param int<0, 255> $version */
function key_use(int $version): void
{
    if (!isset(master_keys()[$version])) {
        forget_master_keys();
    }
    if (!isset(master_keys()[$version])) {
        throw new RuntimeException('there is no master key of version ' . $version);
    }
    key_slot($version);
}

/** @return int<0, 255> */
function key_newest(): int
{
    return (int) array_key_last(master_keys());
}

/** @return int<1, 255> */
function key_version(): int
{
    if (key_slot() === null) {
        key_sync();
    }
    return key_slot() ?? throw new RuntimeException('no master key is in use');
}

function derived_key(int $id, int $version): string
{
    $keys = master_keys();
    if (!isset($keys[$version])) {
        throw new RuntimeException('there is no master key of version ' . $version);
    }
    return sodium_crypto_kdf_derive_from_key(32, $id, 'bmostudi', $keys[$version]);
}

function subkey(int $id): string
{
    if ($id < 1 || $id > 4) {
        throw new InvalidArgumentException('there is no subkey ' . $id);
    }
    return derived_key($id, key_version());
}

function seal_aad(string $table, string $column, string $id, int $version): string
{
    if (
        !preg_match('/^[a-z][a-z0-9_]{0,31}$/D', $table) ||
        !preg_match('/^[a-z][a-z0-9_]{0,31}$/D', $column) ||
        !preg_match('/^[A-Za-z0-9_-]{1,64}$/D', $id)
    ) {
        throw new InvalidArgumentException('segl');
    }
    return 'bmo-studio/v1/felt|' . $table . '|' . $column . '|' . $id . '|' . $version;
}

function seal(string $table, string $column, string $id, mixed $value): string
{
    $version = key_version();
    $aad = seal_aad($table, $column, $id, $version);
    $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
    $json = json_exact($value);
    return "\x01" .
        chr($version) .
        $nonce .
        sodium_crypto_aead_xchacha20poly1305_ietf_encrypt(
            $json,
            $aad,
            $nonce,
            derived_key(1, $version),
        );
}

function open_sealed(string $table, string $column, string $id, ?string $blob): mixed
{
    if ($blob === null) {
        return null;
    }
    if (strlen($blob) < 42 || $blob[0] !== "\x01") {
        throw new RuntimeException('segl');
    }
    $version = ord($blob[1]);
    if ($version !== key_version() && $version !== key_previous()) {
        if (key_previous() !== null || in_tx()) {
            throw new RuntimeException('segl');
        }
        key_sync();
        if ($version !== key_version()) {
            throw new RuntimeException('segl');
        }
    }
    if (!isset(master_keys()[$version])) {
        throw new RuntimeException('segl');
    }
    $aad = seal_aad($table, $column, $id, $version);
    $json = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt(
        substr($blob, 26),
        $aad,
        substr($blob, 2, 24),
        derived_key(1, $version),
    );
    if (!is_string($json)) {
        throw new RuntimeException('segl');
    }
    return json_decode($json, true, 512, JSON_THROW_ON_ERROR);
}

function lookup(string $purpose, string $value): string
{
    if (!in_array($purpose, LOOKUP_PURPOSES, true)) {
        throw new InvalidArgumentException('opslag');
    }
    return bin2hex(sodium_crypto_generichash($purpose . "\0" . $value, subkey(2), 32));
}

function random_id(): string
{
    return bin2hex(random_bytes(8));
}

function b64u(string $bytes): string
{
    return sodium_bin2base64($bytes, SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING);
}

function b64u_decode(string $text): string
{
    if (!preg_match('/^[A-Za-z0-9_-]*$/D', $text) || strlen($text) % 4 === 1) {
        throw new InvalidArgumentException('b64u');
    }
    try {
        $bytes = sodium_base642bin($text, SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING);
    } catch (SodiumException) {
        throw new InvalidArgumentException('b64u');
    }
    if (b64u($bytes) !== $text) {
        throw new InvalidArgumentException('b64u');
    }
    return $bytes;
}

/** @phpstan-assert-if-true =string $value */
function is_digest(mixed $value): bool
{
    return is_string($value) && preg_match('/^[0-9a-f]{64}$/D', $value) === 1;
}

function ed25519_valid(string $signature, string $message, string $publicKey): bool
{
    return strlen($signature) === SODIUM_CRYPTO_SIGN_BYTES &&
        strlen($publicKey) === SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES &&
        sodium_crypto_sign_verify_detached($signature, $message, $publicKey);
}
