<?php
declare(strict_types=1);

require_once __DIR__ . '/publish-file.php';
require_once __DIR__ . '/team-keys.php';

const PUBLISH_CANDIDATE_SECONDS = 120;
const PUBLISH_ED_BYTES = 64;
const PUBLISH_ML_BYTES = 4627;

function publish_message(int $nr, string $tid, int $key, string $rootHex, string $logHex): string
{
    return implode("\n", [
        'bmo-studio/v1/udgivet',
        (string) $nr,
        $tid,
        (string) $key,
        $rootHex,
        $logHex,
    ]);
}

function publish_last_nr(): int
{
    return db_int('SELECT COALESCE(MAX(nr), 0) FROM udgivelse');
}

/**
 * The map only believes the keys written in its own code, so a new one has to be there first. A key
 * in brackets counts for one list that is out already, and not for the next.
 *
 * @param Team $team
 */
function publish_map_knows(array $team): bool
{
    $file = dirname(app_dir()) . '/public_html/assets/js/places/publication.js';
    if (!is_file($file)) {
        return true;
    }
    $key = '/\b' . $team['nr'] . ':\s*[\'"]' . preg_quote(b64u($team['ed']), '/') . '[\'"]/';
    return preg_match($key, (string) file_get_contents($file)) === 1;
}

/** @return Row what the browser signs */
function publish_start(): array
{
    $team = team_keys();
    if ($team === null) {
        fail(403, 'laast');
    }
    if (!publish_map_knows($team)) {
        fail(409, 'kort');
    }
    return tx(static function () use ($team): array {
        $time = now();
        db_run('DELETE FROM kandidat WHERE udloeber < ?', [$time]);
        $leaves = public_leaves();
        if ($leaves === []) {
            fail(409, 'tom');
        }
        $root = bin2hex(merkle_root(array_map(merkle_leaf_hash(...), $leaves)));
        $nr = publish_last_nr() + 1;
        $log = log_open_head();
        db_run('INSERT INTO kandidat (id, nr, tid, rod, log, udloeber) VALUES (?, ?, ?, ?, ?, ?)', [
            random_id(),
            $nr,
            $time,
            $root,
            $log,
            $time + PUBLISH_CANDIDATE_SECONDS,
        ]);
        return [
            'nr' => $nr,
            'tid' => $time,
            'noegle' => $team['nr'],
            'log' => $log,
            'blade' => $leaves,
        ];
    });
}

function publish_ml_valid(string $message, string $publicKey, string $signature): bool
{
    $reply = pq_call([
        'op' => 'verificer',
        'besked' => b64u($message),
        'pk' => b64u($publicKey),
        'sig' => b64u($signature),
    ]);
    if ($reply['ok'] !== true || !is_bool($reply['gyldig'] ?? null)) {
        throw new PqError('svar');
    }
    return $reply['gyldig'];
}

/**
 * Finds the start that was signed. Several can wait with the same number and root, so the
 * signature tells which.
 *
 * @param Team $team
 * @return array{id: string, time: int, log: string, message: string}
 */
function publish_candidate(int $nr, string $root, string $ed, array $team, string $member): array
{
    if ($nr <= publish_last_nr()) {
        fail(409, 'rev');
    }
    $rows = db_rows(
        'SELECT id, tid, log FROM kandidat WHERE nr = ? AND rod = ? AND udloeber >= ? ORDER BY tid DESC',
        [$nr, $root, now()],
    );
    if ($rows === []) {
        fail(409, 'rev');
    }
    foreach ($rows as $row) {
        $time = (int) $row['tid'];
        $message = publish_message($nr, publish_time($time), $team['nr'], $root, $row['log']);
        if (ed25519_valid($ed, $message, $team['ed'])) {
            return [
                'id' => $row['id'],
                'time' => $time,
                'log' => $row['log'],
                'message' => $message,
            ];
        }
    }
    publish_refuse_signature('ed', $member);
}

/** @param Team $team */
function publish_check_ml(string $message, string $ml, array $team, string $member): void
{
    try {
        $valid = publish_ml_valid($message, $team['ml'], $ml);
    } catch (PqError) {
        fail_logged(500, 'server', 'pq', $member);
    }
    if (!$valid) {
        publish_refuse_signature('ml', $member);
    }
}

function publish_refuse_signature(string $field, string $member): never
{
    fail_logged(422, 'ugyldig', 'signatur', $member, ['felt' => $field], ['felt' => $field]);
}

/**
 * @param array<string, mixed> $input
 * @return array{nr: int, tid: int}
 */
function publish_finish(array $input, string $member): array
{
    $nr = $input['nr'] ?? null;
    if (!is_int($nr) || $nr < 1) {
        invalid_field('nr');
    }
    $root = $input['rod'] ?? null;
    if (!is_digest($root)) {
        invalid_field('rod');
    }
    $ed = body_bytes($input['ed'] ?? null, 'ed', PUBLISH_ED_BYTES, PUBLISH_ED_BYTES);
    $ml = body_bytes($input['ml'] ?? null, 'ml', PUBLISH_ML_BYTES, PUBLISH_ML_BYTES);
    $team = team_keys();
    if ($team === null) {
        fail(403, 'laast');
    }
    $candidate = publish_candidate($nr, $root, $ed, $team, $member);
    publish_check_ml($candidate['message'], $ml, $team, $member);
    $edition = [
        'nr' => $nr,
        'time' => $candidate['time'],
        'key' => $team['nr'],
        'root' => $root,
        'log' => $candidate['log'],
        'ed' => $ed,
        'ml' => $ml,
    ];
    $staged = [];
    try {
        tx(static function () use ($candidate, $edition, $member, &$staged): void {
            $staged = publish_stage(publish_commit($candidate['id'], $edition, $member));
        });
        // The lock was open for a moment, so a newer edition may already be out.
        tx(static function () use ($staged, $nr): void {
            if (publish_last_nr() === $nr) {
                publish_switch($staged);
            }
        });
    } finally {
        publish_unstage($staged);
    }
    return ['nr' => $nr, 'tid' => $candidate['time']];
}

/**
 * Publishes only if nothing has changed since the browser signed.
 *
 * @param Edition $edition
 * @return array<string, string> the public files, text by path
 */
function publish_commit(string $candidate, array $edition, string $member): array
{
    if (db_run('DELETE FROM kandidat WHERE id = ?', [$candidate])->rowCount() !== 1) {
        fail(409, 'rev');
    }
    $leaves = public_leaves();
    $hashes = array_map(merkle_leaf_hash(...), $leaves);
    $unchanged =
        hash_equals($edition['root'], bin2hex(merkle_root($hashes))) &&
        publish_last_nr() + 1 === $edition['nr'] &&
        (team_keys()['nr'] ?? null) === $edition['key'] &&
        hash_equals($edition['log'], log_open_head());
    if (!$unchanged) {
        fail(409, 'rev');
    }
    db_run(
        'INSERT INTO udgivelse (nr, tid, medlem, rod, noegle, antal, log) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
            $edition['nr'],
            $edition['time'],
            $member,
            $edition['root'],
            $edition['key'],
            count($leaves),
            $edition['log'],
        ],
    );
    publish_mark_places($leaves, now());
    log_append('udgiv', $member, [
        'nr' => $edition['nr'],
        'antal' => count($leaves),
        'rod' => $edition['root'],
    ]);
    return publish_derived($leaves) + [
        publish_path() => publish_snapshot($edition, $hashes, $leaves),
    ];
}

/** @param list<string> $leaves */
function publish_mark_places(array $leaves, int $time): void
{
    foreach ($leaves as $text) {
        $leaf = json_decode($text, true, 64, JSON_THROW_ON_ERROR);
        db_run('UPDATE sted SET udgivet = ? WHERE slug_h = ? AND slettet IS NULL', [
            $time,
            lookup('slug', $leaf['slug']),
        ]);
    }
}
