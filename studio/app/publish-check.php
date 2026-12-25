<?php
declare(strict_types=1);

function publish_shape(mixed $file): bool
{
    $hex = static fn(mixed $value): bool => is_string($value) &&
        preg_match('/^[0-9a-f]{64}$/D', $value) === 1;
    if (
        !is_array($file) ||
        ($file['v'] ?? null) !== 1 ||
        !is_int($file['nr'] ?? null) ||
        $file['nr'] < 1 ||
        !is_int($file['noegle'] ?? null)
    ) {
        return false;
    }
    if (
        !is_string($file['tid'] ?? null) ||
        preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/D', $file['tid']) !== 1 ||
        !$hex($file['rod'] ?? null) ||
        !$hex($file['log'] ?? null)
    ) {
        return false;
    }
    $sig = $file['sig'] ?? null;
    if (
        !is_array($sig) ||
        !is_string($sig['ed25519'] ?? null) ||
        !is_string($sig['mldsa87'] ?? null)
    ) {
        return false;
    }
    $hashes = $file['hash'] ?? null;
    $leaves = $file['blade'] ?? null;
    if (
        !is_array($hashes) ||
        !array_is_list($hashes) ||
        !is_array($leaves) ||
        !array_is_list($leaves) ||
        count($hashes) !== count($leaves)
    ) {
        return false;
    }
    foreach ($hashes as $index => $hash) {
        if (!$hex($hash) || !is_string($leaves[$index])) {
            return false;
        }
    }
    return true;
}

function publish_signature_bytes(string $text, int $size): ?string
{
    try {
        $raw = b64u_decode($text);
    } catch (Throwable) {
        return null;
    }
    return strlen($raw) === $size ? $raw : null;
}

function publish_verify(string $text, array $team): array
{
    $result = [
        'fejl' => null,
        'nr' => null,
        'tid' => null,
        'noegle' => null,
        'rod' => null,
        'antal' => 0,
        'blade' => [],
        'faldet' => [],
    ];
    try {
        $file = json_decode($text, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        return ['fejl' => 'format'] + $result;
    }
    if (!publish_shape($file)) {
        return ['fejl' => 'format'] + $result;
    }
    $result =
        [
            'nr' => $file['nr'],
            'tid' => $file['tid'],
            'noegle' => $file['noegle'],
            'rod' => $file['rod'],
            'log' => $file['log'],
            'antal' => count($file['blade']),
        ] + $result;
    if ($file['noegle'] !== $team['nr']) {
        return ['fejl' => 'noegle'] + $result;
    }
    $message = publish_message(
        $file['nr'],
        $file['tid'],
        $file['noegle'],
        $file['rod'],
        $file['log'],
    );
    $ed = publish_signature_bytes($file['sig']['ed25519'], PUBLISH_ED_BYTES);
    if ($ed === null || !sodium_crypto_sign_verify_detached($ed, $message, $team['ed'])) {
        return ['fejl' => 'ed'] + $result;
    }
    $ml = publish_signature_bytes($file['sig']['mldsa87'], PUBLISH_ML_BYTES);
    try {
        if ($ml === null || !publish_ml_valid($message, $team['ml'], $ml)) {
            return ['fejl' => 'ml'] + $result;
        }
    } catch (PqError) {
        return ['fejl' => 'pq'] + $result;
    }
    $hashes = array_map('hex2bin', $file['hash']);
    if (!hash_equals($file['rod'], bin2hex(merkle_root($hashes)))) {
        return ['fejl' => 'rod'] + $result;
    }
    foreach ($file['blade'] as $index => $leaf) {
        if (hash_equals($file['hash'][$index], bin2hex(merkle_leaf_hash($leaf)))) {
            $result['blade'][] = $leaf;
        } else {
            $result['faldet'][] = $index;
        }
    }
    return $result;
}

function publish_file_head(): ?array
{
    $text = publish_read();
    $file = $text === null ? null : json_decode($text, true, 64);
    return publish_shape($file) ? ['nr' => $file['nr'], 'log' => $file['log']] : null;
}

function publish_heads(?array $file): ?int
{
    $lines = [];
    foreach (
        db_run("SELECT nr, tekst FROM logbog WHERE art = 'udgiv' ORDER BY nr")->fetchAll()
        as $row
    ) {
        $text = log_text($row);
        $detail = $text === null ? null : json_decode($text, true, 64);
        if (is_array($detail) && is_int($detail['nr'] ?? null) && !isset($lines[$detail['nr']])) {
            $lines[$detail['nr']] = (int) $row['nr'];
        }
    }
    foreach (db_run('SELECT nr, log FROM udgivelse ORDER BY nr')->fetchAll() as $row) {
        $nr = (int) $row['nr'];
        $signed = [$row['log']];
        if ($file !== null && $file['nr'] === $nr) {
            $signed[] = $file['log'];
        }
        $line = $lines[$nr] ?? null;
        $before =
            $line === null
                ? false
                : ($line === 1
                    ? str_repeat('0', 64)
                    : db_run('SELECT aaben FROM logbog WHERE nr = ?', [$line - 1])->fetchColumn());
        foreach ($signed as $head) {
            if (!is_string($before) || !is_string($head) || !hash_equals($before, $head)) {
                return $nr;
            }
        }
    }
    return null;
}

function publish_status(): array
{
    $latest = db_run('SELECT nr, rod FROM udgivelse ORDER BY nr DESC LIMIT 1')->fetch();
    $status = [
        'db' => $latest === false ? 0 : (int) $latest['nr'],
        'fil' => false,
        'tjek' => null,
        'aeldre' => false,
        'rod_db' => true,
        'hoved' => publish_heads(null),
    ];
    $text = publish_read();
    if ($text === null) {
        return $status;
    }
    $team = publish_team();
    $status['fil'] = true;
    if ($team === null) {
        return $status;
    }
    $check = publish_verify($text, $team);
    $status['tjek'] = $check;
    if ($check['fejl'] === null) {
        $status['hoved'] = publish_heads(['nr' => $check['nr'], 'log' => $check['log']]);
    }
    if ($check['nr'] !== null) {
        $status['aeldre'] = $check['nr'] < $status['db'];
        $row = db_run('SELECT rod FROM udgivelse WHERE nr = ?', [$check['nr']])->fetch();
        $status['rod_db'] = $row !== false && hash_equals($row['rod'], (string) $check['rod']);
    }
    return $status;
}
