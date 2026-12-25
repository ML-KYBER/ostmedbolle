<?php
declare(strict_types=1);

require_once __DIR__ . '/publish.php';

function publish_signature_bytes(string $text, int $size): ?string
{
    try {
        $raw = b64u_decode($text);
    } catch (InvalidArgumentException) {
        return null;
    }
    return strlen($raw) === $size ? $raw : null;
}

/**
 * The places are looked at one by one, so a changed one falls out and the rest still count.
 *
 * @param Team $team
 * @return SignedCheck
 */
function publish_verify(string $text, array $team): array
{
    $result = ['fejl' => 'format', 'fil' => null, 'blade' => [], 'faldet' => []];
    $file = json_decode($text, true, 64);
    if (!publish_shape($file)) {
        return $result;
    }
    $result['fil'] = $file;
    $result['fejl'] = publish_fault($file, $team);
    if ($result['fejl'] !== null) {
        return $result;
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

/**
 * @param SignedList $file
 * @param Team $team
 * @return 'noegle'|'ed'|'ml'|'pq'|'rod'|null
 */
function publish_fault(array $file, array $team): ?string
{
    if ($file['noegle'] !== $team['nr']) {
        return 'noegle';
    }
    $message = publish_message(
        $file['nr'],
        $file['tid'],
        $file['noegle'],
        $file['rod'],
        $file['log'],
    );
    $ed = publish_signature_bytes($file['sig']['ed25519'], PUBLISH_ED_BYTES);
    if ($ed === null || !ed25519_valid($ed, $message, $team['ed'])) {
        return 'ed';
    }
    $ml = publish_signature_bytes($file['sig']['mldsa87'], PUBLISH_ML_BYTES);
    try {
        if ($ml === null || !publish_ml_valid($message, $team['ml'], $ml)) {
            return 'ml';
        }
    } catch (PqError) {
        return 'pq';
    }
    $root = merkle_root(array_map(sodium_hex2bin(...), $file['hash']));
    return hash_equals($file['rod'], bin2hex($root)) ? null : 'rod';
}

/** @return SignedList|null */
function publish_file_shaped(): ?array
{
    $file = publish_file();
    return publish_shape($file) ? $file : null;
}

/**
 * @param SignedList|null $file
 * @return int|null the first publish that does not fit
 */
function publish_heads(?array $file): ?int
{
    $lines = publish_log_lines();
    foreach (db_rows('SELECT nr, log FROM udgivelse ORDER BY nr') as $row) {
        $nr = (int) $row['nr'];
        $signed = [$row['log']];
        if ($file !== null && $file['nr'] === $nr) {
            $signed[] = $file['log'];
        }
        $before = isset($lines[$nr]) ? publish_head_before($lines[$nr]) : null;
        foreach ($signed as $head) {
            if ($before === null || !is_string($head) || !hash_equals($before, $head)) {
                return $nr;
            }
        }
    }
    return null;
}

/** @return array<int, int> the logbook's line for each publish */
function publish_log_lines(): array
{
    $lines = [];
    foreach (db_rows("SELECT nr, tekst FROM logbog WHERE art = 'udgiv' ORDER BY nr") as $row) {
        $nr = log_detail($row)['nr'] ?? null;
        if (is_int($nr) && !isset($lines[$nr])) {
            $lines[$nr] = (int) $row['nr'];
        }
    }
    return $lines;
}

function publish_head_before(int $line): ?string
{
    if ($line === 1) {
        return str_repeat('0', 64);
    }
    $open = db_value('SELECT aaben FROM logbog WHERE nr = ?', [$line - 1]);
    return is_string($open) ? $open : null;
}

/** @return array{db: int, fil: bool, tjek: SignedCheck|null, aeldre: bool, rod_db: bool, hoved: int|null} */
function publish_status(): array
{
    $status = [
        'db' => publish_last_nr(),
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
    $status['fil'] = true;
    $team = team_keys();
    if ($team === null) {
        return $status;
    }
    $check = publish_verify($text, $team);
    $status['tjek'] = $check;
    $file = $check['fil'];
    if ($file === null) {
        return $status;
    }
    if ($check['fejl'] === null) {
        $status['hoved'] = publish_heads($file);
    }
    $status['aeldre'] = $file['nr'] < $status['db'];
    $root = db_value('SELECT rod FROM udgivelse WHERE nr = ?', [$file['nr']]);
    $status['rod_db'] = is_string($root) && hash_equals($root, $file['rod']);
    return $status;
}
