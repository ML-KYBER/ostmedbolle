<?php
declare(strict_types=1);

const PUBLISH_CANDIDATE_SECONDS = 120;
const PUBLISH_ED_BYTES = 64;
const PUBLISH_ML_BYTES = 4627;
const PUBLISH_JSON = JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;

function publish_time(int $unix): string
{
    return gmdate('Y-m-d\TH:i:s\Z', $unix);
}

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

function publish_team(): ?array
{
    $row = db_run('SELECT nr, ed, ml FROM hold ORDER BY nr DESC LIMIT 1')->fetch();
    if ($row === false) {
        return null;
    }
    $nr = (int) $row['nr'];
    return [
        'nr' => $nr,
        'ed' => b64u_decode(open_sealed('hold', 'ed', (string) $nr, $row['ed'])),
        'ml' => b64u_decode(open_sealed('hold', 'ml', (string) $nr, $row['ml'])),
    ];
}

function publish_key_holder(array $session): array
{
    $team = publish_team();
    $prf = (int) db_run('SELECT prf FROM passkey WHERE id = ?', [
        $session['passkey'],
    ])->fetchColumn();
    $mine = db_run('SELECT hold_nr FROM e2e WHERE passkey = ? AND hold IS NOT NULL', [
        $session['passkey'],
    ])->fetchColumn();
    if ($team === null || $prf !== 1 || $mine === false || (int) $mine !== $team['nr']) {
        fail(403, 'laast');
    }
    return $team;
}

function publish_last_nr(): int
{
    return (int) db_run('SELECT COALESCE(MAX(nr), 0) FROM udgivelse')->fetchColumn();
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

function publish_signed_leaves(): ?array
{
    $text = publish_read();
    $file = $text === null ? null : json_decode($text, true, 64);
    if (!is_array($file) || !is_array($file['blade'] ?? null) || !is_array($file['hash'] ?? null)) {
        return null;
    }
    $kept = [];
    foreach ($file['blade'] as $index => $leaf) {
        $hash = $file['hash'][$index] ?? null;
        if (
            is_string($leaf) &&
            is_string($hash) &&
            hash_equals($hash, bin2hex(merkle_leaf_hash($leaf)))
        ) {
            $kept[] = $leaf;
        }
    }
    return publish_leaves_by_slug($kept);
}

function publish_start(string $member): array
{
    $team = publish_team();
    if ($team === null) {
        fail(403, 'laast');
    }
    return tx(static function () use ($team): array {
        $time = now();
        db_run('DELETE FROM kandidat WHERE udloeber < ?', [$time]);
        $leaves = public_leaves();
        $root = bin2hex(merkle_root(array_map('merkle_leaf_hash', $leaves)));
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

function publish_signature(mixed $value, string $field, int $size): string
{
    if (
        !is_string($value) ||
        strlen($value) > intdiv($size * 4 + 2, 3) ||
        preg_match('/^[A-Za-z0-9_-]+$/D', $value) !== 1
    ) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    try {
        $raw = b64u_decode($value);
    } catch (Throwable) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    if (strlen($raw) !== $size) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    return $raw;
}

function publish_refuse(
    ?string $member,
    array $detail,
    int $status,
    string $code,
    array $extra = [],
): never {
    tx(static fn() => log_append('afvist', $member, $detail));
    fail($status, $code, $extra);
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

function publish_candidate(int $nr, string $root, string $ed, array $team, string $member): array
{
    if ($nr <= publish_last_nr()) {
        fail(409, 'rev');
    }
    $rows = db_run(
        'SELECT id, nr, tid, rod, log FROM kandidat WHERE nr = ? AND rod = ? AND udloeber >= ? ORDER BY tid DESC',
        [$nr, $root, now()],
    )->fetchAll();
    if ($rows === []) {
        fail(409, 'rev');
    }
    foreach ($rows as $row) {
        $message = publish_message(
            $nr,
            publish_time((int) $row['tid']),
            $team['nr'],
            $root,
            $row['log'],
        );
        if (sodium_crypto_sign_verify_detached($ed, $message, $team['ed'])) {
            return $row + ['besked' => $message];
        }
    }
    publish_refuse($member, ['grund' => 'signatur', 'felt' => 'ed'], 422, 'ugyldig', [
        'felt' => 'ed',
    ]);
}

function publish_check_ml(string $message, string $ml, array $team, string $member): void
{
    try {
        $valid = publish_ml_valid($message, $team['ml'], $ml);
    } catch (PqError) {
        publish_refuse($member, ['grund' => 'pq'], 500, 'server');
    }
    if (!$valid) {
        publish_refuse($member, ['grund' => 'signatur', 'felt' => 'ml'], 422, 'ugyldig', [
            'felt' => 'ml',
        ]);
    }
}

function publish_finish(array $input, string $member): array
{
    $nr = $input['nr'] ?? null;
    if (!is_int($nr) || $nr < 1) {
        fail(422, 'ugyldig', ['felt' => 'nr']);
    }
    $root = $input['rod'] ?? null;
    if (!is_string($root) || preg_match('/^[0-9a-f]{64}$/D', $root) !== 1) {
        fail(422, 'ugyldig', ['felt' => 'rod']);
    }
    $ed = publish_signature($input['ed'] ?? null, 'ed', PUBLISH_ED_BYTES);
    $ml = publish_signature($input['ml'] ?? null, 'ml', PUBLISH_ML_BYTES);
    $team = publish_team();
    if ($team === null) {
        fail(403, 'laast');
    }
    $candidate = publish_candidate($nr, $root, $ed, $team, $member);
    publish_check_ml($candidate['besked'], $ml, $team, $member);
    $snapshot = [
        'nr' => $nr,
        'tid' => (int) $candidate['tid'],
        'noegle' => $team['nr'],
        'rod' => $root,
        'log' => $candidate['log'],
        'ed' => $ed,
        'ml' => $ml,
    ];
    return tx(static function () use ($candidate, $snapshot, $member): array {
        if (db_run('DELETE FROM kandidat WHERE id = ?', [$candidate['id']])->rowCount() !== 1) {
            fail(409, 'rev');
        }
        $leaves = public_leaves();
        $hashes = array_map('merkle_leaf_hash', $leaves);
        $current = publish_team();
        if (
            !hash_equals($snapshot['rod'], bin2hex(merkle_root($hashes))) ||
            publish_last_nr() + 1 !== $snapshot['nr'] ||
            $current === null ||
            $current['nr'] !== $snapshot['noegle'] ||
            !hash_equals($snapshot['log'], log_open_head())
        ) {
            fail(409, 'rev');
        }
        db_run(
            'INSERT INTO udgivelse (nr, tid, medlem, rod, noegle, antal, log) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                $snapshot['nr'],
                $snapshot['tid'],
                $member,
                $snapshot['rod'],
                $snapshot['noegle'],
                count($leaves),
                $snapshot['log'],
            ],
        );
        publish_mark_places($leaves, now());
        log_append('udgiv', $member, [
            'nr' => $snapshot['nr'],
            'antal' => count($leaves),
            'rod' => $snapshot['rod'],
        ]);
        publish_derived($leaves);
        publish_write(publish_path(), publish_snapshot($snapshot, $hashes, $leaves));
        return ['nr' => $snapshot['nr'], 'tid' => $snapshot['tid']];
    });
}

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

function publish_snapshot(array $snapshot, array $hashes, array $leaves): string
{
    return json_encode(
        [
            'v' => 1,
            'nr' => $snapshot['nr'],
            'tid' => publish_time($snapshot['tid']),
            'noegle' => $snapshot['noegle'],
            'rod' => $snapshot['rod'],
            'log' => $snapshot['log'],
            'sig' => ['ed25519' => b64u($snapshot['ed']), 'mldsa87' => b64u($snapshot['ml'])],
            'hash' => array_map('bin2hex', $hashes),
            'blade' => $leaves,
        ],
        PUBLISH_JSON,
    );
}

function publish_write(string $path, string $text): void
{
    $temp = $path . '.ny-' . bin2hex(random_bytes(6));
    try {
        if (
            file_put_contents($temp, $text, LOCK_EX) !== strlen($text) ||
            !chmod($temp, 0600) ||
            !rename($temp, $path)
        ) {
            throw new RuntimeException('skriv');
        }
    } finally {
        if (is_file($temp)) {
            unlink($temp);
        }
    }
}

function publish_derived(array $leaves): void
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
    publish_write($dir . '/steder.json', json_encode((object) $open, PUBLISH_JSON));
    publish_write($dir . '/anmeldt.json', json_encode((object) $reviewed, PUBLISH_JSON));
}
