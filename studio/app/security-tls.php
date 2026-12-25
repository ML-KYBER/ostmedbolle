<?php
declare(strict_types=1);

require_once __DIR__ . '/security-rows.php';

const SECURITY_TLS_FRESH = 3600;
const SECURITY_TLS_RETRY = 300;

/** @return array{tid: int, ok: bool}|null */
function security_tls_cached(): ?array
{
    $value = meta_read('tls');
    if (!is_array($value) || !is_int($value['tid'] ?? null) || !is_bool($value['ok'] ?? null)) {
        return null;
    }
    $age = now() - $value['tid'];
    $limit = $value['ok'] ? SECURITY_TLS_FRESH : SECURITY_TLS_RETRY;
    $isFresh = $age >= 0 && $age < $limit;
    return $isFresh ? ['tid' => $value['tid'], 'ok' => $value['ok']] : null;
}

/** @return array{tid: int, ok: bool}|null */
function security_tls_fresh(string $host): ?array
{
    $handle = fopen(data_dir_ready() . '/tls.lock', 'c');
    if ($handle === false || !flock($handle, LOCK_EX)) {
        return null;
    }
    try {
        $cached = security_tls_cached();
        if ($cached !== null) {
            return $cached;
        }
        try {
            $reply = pq_call(['op' => 'tls', 'vaert' => $host]);
        } catch (PqError) {
            return null;
        }
        $value = [
            'tid' => now(),
            'ok' =>
                $reply['ok'] === true &&
                ($reply['protokol'] ?? null) === 'TLSv1.3' &&
                ($reply['gruppe'] ?? null) === 'X25519MLKEM768',
        ];
        tx(static fn() => meta_write('tls', $value));
        return $value;
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

/** @return Row */
function security_connection(): array
{
    $host = parse_url((string) config('origin'), PHP_URL_HOST);
    if (is_test() || !is_string($host) || $host === '') {
        return security_row('forbindelse', null, 'Kan ikke tjekkes på en testserver');
    }
    $found = security_tls_cached() ?? security_tls_fresh($host);
    if ($found === null) {
        return security_row('forbindelse', null, 'Kunne ikke tjekkes lige nu');
    }
    if (!$found['ok']) {
        return security_row('forbindelse', false, 'Serveren svarede ikke med X25519MLKEM768');
    }
    return security_row('forbindelse', true, 'Tjekket ' . date('H.i', $found['tid']));
}
