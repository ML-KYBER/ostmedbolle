<?php
declare(strict_types=1);

function publish_time(int $unix): string
{
    return gmdate('Y-m-d\TH:i:s\Z', $unix);
}

function publish_path(): string
{
    return data_dir_ready() . '/udgivet.json';
}

function publish_read(): ?string
{
    $path = publish_path();
    if (!is_file($path)) {
        return null;
    }
    $text = file_get_contents($path);
    return is_string($text) ? $text : null;
}

function publish_file(): mixed
{
    $text = publish_read();
    return $text === null ? null : json_decode($text, true, 64);
}

/**
 * Writes the new files beside the old ones. Nobody reads them yet.
 *
 * @param array<string, string> $files text by path
 * @return array<string, string> the waiting file by path
 */
function publish_stage(array $files): array
{
    $staged = [];
    try {
        foreach ($files as $path => $text) {
            $temp = $path . '.ny-' . bin2hex(random_bytes(6));
            $staged[$path] = $temp;
            if (file_put_contents($temp, $text, LOCK_EX) !== strlen($text) || !chmod($temp, 0600)) {
                throw new RuntimeException('skriv');
            }
        }
    } catch (Throwable $error) {
        publish_unstage($staged);
        throw $error;
    }
    return $staged;
}

/** @param array<string, string> $staged */
function publish_unstage(array $staged): void
{
    foreach ($staged as $temp) {
        if (is_file($temp)) {
            unlink($temp);
        }
    }
}

/**
 * Puts the waiting files in place, all of them or none.
 *
 * @param array<string, string> $staged
 */
function publish_switch(array $staged): void
{
    $replaced = [];
    try {
        foreach ($staged as $path => $temp) {
            $old = is_file($path) ? file_get_contents($path) : null;
            if ($old === false || !rename($temp, $path)) {
                throw new RuntimeException('skriv');
            }
            $replaced[$path] = $old;
        }
    } catch (Throwable $error) {
        publish_put_back($replaced);
        throw $error;
    }
}

/** @param array<string, string|null> $replaced the old text by path, null where there was no file */
function publish_put_back(array $replaced): void
{
    foreach (publish_stage(array_filter($replaced, is_string(...))) as $path => $temp) {
        rename($temp, $path);
    }
    foreach (array_keys($replaced, null, true) as $path) {
        unlink($path);
    }
}

/** @phpstan-assert-if-true SignedList $file */
function publish_shape(mixed $file): bool
{
    return is_array($file) &&
        ($file['v'] ?? null) === 1 &&
        is_int($file['nr'] ?? null) &&
        $file['nr'] >= 1 &&
        is_string($file['tid'] ?? null) &&
        preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/D', $file['tid']) === 1 &&
        is_int($file['noegle'] ?? null) &&
        is_digest($file['rod'] ?? null) &&
        is_digest($file['log'] ?? null) &&
        is_string($file['sig']['ed25519'] ?? null) &&
        is_string($file['sig']['mldsa87'] ?? null) &&
        publish_leaves_shape($file['hash'] ?? null, $file['blade'] ?? null);
}

function publish_leaves_shape(mixed $hashes, mixed $leaves): bool
{
    return is_array($hashes) &&
        is_array($leaves) &&
        array_is_list($hashes) &&
        array_is_list($leaves) &&
        count($hashes) === count($leaves) &&
        array_all($hashes, static fn(mixed $hash): bool => is_digest($hash)) &&
        array_all($leaves, static fn(mixed $leaf): bool => is_string($leaf));
}

/**
 * @param array<string> $leaves
 * @return array<string>
 */
function publish_leaves_by_slug(array $leaves): array
{
    $bySlug = [];
    foreach ($leaves as $text) {
        $leaf = json_decode($text, true, 64);
        if (is_array($leaf) && is_string($leaf['slug'] ?? null)) {
            $bySlug[$leaf['slug']] = $text;
        }
    }
    return $bySlug;
}

/** @return array<string>|null by slug, only those that fit their hash */
function publish_signed_leaves(): ?array
{
    $file = publish_file();
    if (!is_array($file) || !is_array($file['blade'] ?? null) || !is_array($file['hash'] ?? null)) {
        return null;
    }
    $kept = [];
    foreach ($file['blade'] as $index => $leaf) {
        $hash = $file['hash'][$index] ?? null;
        $fits =
            is_string($leaf) &&
            is_string($hash) &&
            hash_equals($hash, bin2hex(merkle_leaf_hash($leaf)));
        if ($fits) {
            $kept[] = $leaf;
        }
    }
    return publish_leaves_by_slug($kept);
}

/**
 * @param Edition $edition
 * @param list<string> $hashes
 * @param list<string> $leaves
 */
function publish_snapshot(array $edition, array $hashes, array $leaves): string
{
    return json_exact([
        'v' => 1,
        'nr' => $edition['nr'],
        'tid' => publish_time($edition['time']),
        'noegle' => $edition['key'],
        'rod' => $edition['root'],
        'log' => $edition['log'],
        'sig' => ['ed25519' => b64u($edition['ed']), 'mldsa87' => b64u($edition['ml'])],
        'hash' => array_map(bin2hex(...), $hashes),
        'blade' => $leaves,
    ]);
}

/**
 * Two small lists for the public site: which places are open, and which are reviewed.
 *
 * @param list<string> $leaves
 * @return array<string, string> text by path
 */
function publish_derived(array $leaves): array
{
    $dir = data_dir_ready() . '/afledt';
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('afledt');
    }
    $open = [];
    $reviewed = [];
    foreach ($leaves as $text) {
        $leaf = json_decode($text, true, 64, JSON_THROW_ON_ERROR);
        $open[$leaf['slug']] = empty($leaf['lukket']) ? 1 : 0;
        $reviewed[$leaf['slug']] = 1;
    }
    return [
        $dir . '/steder.json' => json_exact((object) $open),
        $dir . '/anmeldt.json' => json_exact((object) $reviewed),
    ];
}
