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
    $result = ['fault' => 'format', 'file' => null, 'leaves' => [], 'dropped' => []];
    $file = json_decode($text, true, 64);
    if (!publish_shape($file)) {
        return $result;
    }
    $result['file'] = $file;
    $result['fault'] = publish_fault($file, $team);
    if ($result['fault'] !== null) {
        return $result;
    }
    foreach ($file['blade'] as $index => $leaf) {
        if (hash_equals($file['hash'][$index], bin2hex(merkle_leaf_hash($leaf)))) {
            $result['leaves'][] = $leaf;
        } else {
            $result['dropped'][] = $index;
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
    return array_column(publish_logged(), 'line', 'nr');
}

/** @return list<array{nr: int, line: int, root: string|null}> what the logbook has on each publish */
function publish_logged(): array
{
    $found = [];
    foreach (db_rows("SELECT nr, tekst FROM logbog WHERE art = 'udgiv' ORDER BY nr") as $row) {
        $detail = log_detail($row);
        $nr = $detail['nr'] ?? null;
        if (is_int($nr) && !isset($found[$nr])) {
            $root = $detail['rod'] ?? null;
            $line = (int) $row['nr'];
            $found[$nr] = ['nr' => $nr, 'line' => $line, 'root' => is_string($root) ? $root : null];
        }
    }
    return array_values($found);
}

/** The table has the root in the clear, so the sealed line in the logbook has to say the same. */
function publish_root_fits(int $nr, string $root): bool
{
    $stored = db_value('SELECT rod FROM udgivelse WHERE nr = ?', [$nr]);
    $logged = array_column(publish_logged(), 'root', 'nr')[$nr] ?? null;
    return is_string($stored) &&
        hash_equals($stored, $root) &&
        hash_equals($logged ?? $stored, $root);
}

function publish_head_before(int $line): ?string
{
    if ($line === 1) {
        return str_repeat('0', 64);
    }
    $open = db_value('SELECT aaben FROM logbog WHERE nr = ?', [$line - 1]);
    return is_string($open) ? $open : null;
}

/**
 * After a change of the team's key the list stays as the old key signed it, until the next publish.
 *
 * @param SignedCheck $check
 * @return array{SignedCheck, bool} and whether an older key of the team fits
 */
function publish_verify_old_key(string $text, array $check): array
{
    $older = team_keys($check['file']['noegle'] ?? 0);
    $again = $older === null ? $check : publish_verify($text, $older);
    return $again['fault'] === null ? [$again, true] : [$check, false];
}

/** @return array{latest: int, hasFile: bool, check: SignedCheck|null, isOldKey: bool, isOlder: bool, rootFits: bool, brokenHead: int|null} */
function publish_status(): array
{
    $status = [
        'latest' => publish_last_nr(),
        'hasFile' => false,
        'check' => null,
        'isOldKey' => false,
        'isOlder' => false,
        'rootFits' => true,
        'brokenHead' => publish_heads(null),
    ];
    $text = publish_read();
    if ($text === null) {
        return $status;
    }
    $status['hasFile'] = true;
    $team = team_keys();
    if ($team === null) {
        return $status;
    }
    $check = publish_verify($text, $team);
    if ($check['fault'] === 'noegle') {
        [$check, $status['isOldKey']] = publish_verify_old_key($text, $check);
    }
    $status['check'] = $check;
    $file = $check['file'];
    if ($file === null) {
        return $status;
    }
    if ($check['fault'] === null) {
        $status['brokenHead'] = publish_heads($file);
    }
    $status['isOlder'] = $file['nr'] < $status['latest'];
    $status['rootFits'] = publish_root_fits($file['nr'], $file['rod']);
    return $status;
}
