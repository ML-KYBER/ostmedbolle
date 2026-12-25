<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/storage.php';

function secret(): string
{
    static $secret = null;
    if ($secret !== null) {
        return $secret;
    }
    $file = data_folder() . '/secret.key';
    if (!is_file($file)) {
        make_secret($file);
    }
    $secret = trim((string) @file_get_contents($file));
    return strlen($secret) < 32 ? refuse(500, 'server') : $secret;
}

/** A finished file is linked into place, so two first requests end with the same key. */
function make_secret(string $file): void
{
    $draft = $file . '.' . bin2hex(random_bytes(6));
    file_put_contents($draft, bin2hex(random_bytes(32)));
    chmod($draft, 0600);
    @link($draft, $file);
    @unlink($draft);
}

function keyed_hash(string $text): string
{
    return hash_hmac('sha256', $text, secret());
}
