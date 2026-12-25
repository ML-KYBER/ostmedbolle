<?php
declare(strict_types=1);

const STATS_VERSION = 1;
const STATS_HOURS_KEPT = 400 * 86400;
const STATS_MONTHS_KEPT = 25;
const STATS_MINUTES = 60;
const STATS_BLOCK = 256;
const STATS_HOURS_PER_LOAD = 2400;
const STATS_SCHEMA = [
    'CREATE TABLE IF NOT EXISTS noegle (id INTEGER PRIMARY KEY CHECK (id = 1), pk BLOB NOT NULL, sat INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS taeller (t INTEGER NOT NULL, felt TEXT NOT NULL, vaerdi TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (t, felt, vaerdi)) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS minut (m INTEGER PRIMARY KEY, n INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS time (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, boks BLOB NOT NULL)',
    'CREATE INDEX IF NOT EXISTS time_t ON time (t)',
    'CREATE TABLE IF NOT EXISTS dag (dag TEXT PRIMARY KEY, boks BLOB NOT NULL, rev INTEGER NOT NULL, aendret INTEGER NOT NULL)',
];

function stats_dir(): string
{
    if (is_test() || PHP_SAPI === 'cli') {
        $dir = getenv('BMO_DATA');
        if (is_string($dir) && $dir !== '' && $dir[0] === '/') {
            return rtrim($dir, '/');
        }
        if (is_test()) {
            return data_dir();
        }
    }
    return dirname(data_dir());
}

function stats_db(bool $create = false): ?PDO
{
    $file = stats_dir() . '/stat.sqlite';
    if (!$create && !is_file($file)) {
        return null;
    }
    $db = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('PRAGMA secure_delete = ON');
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() !== STATS_VERSION) {
        if (!$create) {
            return null;
        }
        $db->exec('BEGIN IMMEDIATE');
        foreach (STATS_SCHEMA as $sql) {
            $db->exec($sql);
        }
        $db->exec('PRAGMA user_version = ' . STATS_VERSION);
        $db->exec('COMMIT');
    }
    @chmod($file, 0600);
    return $db;
}

function stats_tx(PDO $db, callable $fn): mixed
{
    $db->exec('BEGIN IMMEDIATE');
    try {
        $result = $fn();
        $db->exec('COMMIT');
        return $result;
    } catch (Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }
}

function stats_key(PDO $db): ?string
{
    $pk = $db->query('SELECT pk FROM noegle WHERE id = 1')->fetchColumn();
    return is_string($pk) && strlen($pk) === SODIUM_CRYPTO_SCALARMULT_BYTES ? $pk : null;
}

function stats_hour(int $time): int
{
    return intdiv($time, 3600) * 3600;
}

function stats_seal(string $pk, int $t, array $counts): string
{
    $secret = random_bytes(SODIUM_CRYPTO_SCALARMULT_SCALARBYTES);
    $epk = sodium_crypto_scalarmult_base($secret);
    $shared = sodium_crypto_scalarmult($secret, $pk);
    sodium_memzero($secret);
    $key = hash_hkdf('sha256', $shared, 32, 'bmo-stat/v1', $epk . $pk);
    sodium_memzero($shared);
    $json = json_encode(
        ['v' => STATS_VERSION, 't' => $t, 'taeller' => $counts],
        JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
    );
    $json .= str_repeat(' ', STATS_BLOCK - (strlen($json) % STATS_BLOCK));
    $iv = random_bytes(12);
    $tag = '';
    $box = openssl_encrypt(
        $json,
        'aes-256-gcm',
        $key,
        OPENSSL_RAW_DATA,
        $iv,
        $tag,
        'bmo-stat/v1|' . $t,
        16,
    );
    sodium_memzero($key);
    if (!is_string($box)) {
        throw new RuntimeException('segl');
    }
    return chr(STATS_VERSION) . $epk . $iv . $box . $tag;
}

function stats_close(PDO $db, string $pk, int $now): int
{
    $hour = stats_hour($now);
    $rows = $db->prepare('SELECT t, felt, vaerdi, n FROM taeller WHERE t < ? ORDER BY t');
    $rows->execute([$hour]);
    $hours = [];
    foreach ($rows->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $hours[(int) $row['t']][$row['felt']][$row['vaerdi']] = (int) $row['n'];
    }
    $insert = $db->prepare('INSERT INTO time (t, boks) VALUES (?, ?)');
    foreach ($hours as $t => $counts) {
        $insert->bindValue(1, $t, PDO::PARAM_INT);
        $insert->bindValue(2, stats_seal($pk, $t, $counts), PDO::PARAM_LOB);
        $insert->execute();
    }
    if ($hours !== []) {
        $db->prepare('DELETE FROM taeller WHERE t < ?')->execute([$hour]);
    }
    $db->prepare('DELETE FROM time WHERE t < ?')->execute([$hour - STATS_HOURS_KEPT]);
    $db->prepare('DELETE FROM minut WHERE m < ?')->execute([intdiv($now, 60) - STATS_MINUTES]);
    $db->prepare('DELETE FROM dag WHERE dag < ?')->execute([stats_oldest_day($now)]);
    return count($hours);
}

function stats_seal_closed(?PDO $db, int $now): ?string
{
    if ($db === null) {
        return null;
    }
    $pk = stats_key($db);
    if ($pk !== null) {
        stats_tx($db, static fn(): int => stats_close($db, $pk, $now));
    }
    return $pk;
}

function stats_oldest_day(int $now): string
{
    return date('Y-m-d', (int) strtotime('-' . STATS_MONTHS_KEPT . ' months', $now));
}

function stats_open_store(string $name): ?PDO
{
    $file = stats_dir() . '/' . $name;
    if (!is_file($file)) {
        return null;
    }
    $db = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 2,
    ]);
    $db->exec('PRAGMA busy_timeout = 2000');
    $db->exec('PRAGMA query_only = ON');
    return $db;
}

function stats_actions(string $from): array
{
    $days = [];
    $add = static function (string $day, string $kind, int $n) use (&$days, $from): void {
        if ($n > 0 && $day >= $from && preg_match('/^\d{4}-\d{2}-\d{2}$/D', $day) === 1) {
            $days[$day][$kind] = ($days[$day][$kind] ?? 0) + $n;
        }
    };
    $queries = [
        [
            'bedom.sqlite',
            'bedom',
            'SELECT oprettet, COUNT(*) FROM bedom WHERE oprettet >= ? GROUP BY oprettet',
        ],
        ['stem.sqlite', 'stemmer', 'SELECT dag, COUNT(*) FROM stemme WHERE dag >= ? GROUP BY dag'],
    ];
    foreach ($queries as [$file, $kind, $sql]) {
        try {
            $db = stats_open_store($file);
            if ($db === null) {
                continue;
            }
            $query = $db->prepare($sql);
            $query->execute([$from]);
            foreach ($query->fetchAll(PDO::FETCH_NUM) as [$day, $n]) {
                $add((string) $day, $kind, (int) $n);
            }
        } catch (Throwable) {
            continue;
        }
    }
    try {
        $db = stats_open_store('nyhed.sqlite');
        if ($db !== null) {
            $query = $db->prepare('SELECT tid FROM tilmeldt WHERE tid >= ?');
            $query->execute([(int) strtotime($from)]);
            foreach ($query->fetchAll(PDO::FETCH_COLUMN) as $time) {
                $add(date('Y-m-d', (int) $time), 'tilmeldinger', 1);
            }
        }
    } catch (Throwable) {
    }
    try {
        $db = stats_open_store('samtykke.sqlite');
        if ($db !== null) {
            $query = $db->prepare("SELECT tid FROM samtykke WHERE valg = 'ja' AND tid >= ?");
            $query->execute([(int) strtotime($from)]);
            foreach ($query->fetchAll(PDO::FETCH_COLUMN) as $time) {
                $add(date('Y-m-d', (int) $time), 'samtykker', 1);
            }
        }
    } catch (Throwable) {
    }
    $file = stats_dir() . '/scores.json';
    $handle = is_file($file) ? @fopen($file, 'r') : false;
    if ($handle !== false) {
        flock($handle, LOCK_SH);
        $scores = json_decode((string) stream_get_contents($handle), true);
        flock($handle, LOCK_UN);
        fclose($handle);
        foreach (is_array($scores) ? $scores : [] as $key => $list) {
            if (($key !== 'e' && !str_starts_with((string) $key, 'e_')) || !is_array($list)) {
                continue;
            }
            foreach ($list as $entry) {
                if (is_array($entry) && is_string($entry['d'] ?? null)) {
                    $add($entry['d'], 'spil', 1);
                }
            }
        }
    }
    ksort($days);
    return $days;
}

function stats_publishes(int $from): array
{
    $query = db_run("SELECT tid FROM logbog WHERE art = 'udgiv' AND tid >= ? ORDER BY tid", [
        $from,
    ]);
    return array_map('intval', $query->fetchAll(PDO::FETCH_COLUMN));
}

function stats_current(PDO $db, int $now): array
{
    $hour = stats_hour($now);
    $counts = [];
    $rows = $db->prepare('SELECT felt, vaerdi, n FROM taeller WHERE t >= ?');
    $rows->execute([$hour]);
    foreach ($rows->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $counts[$row['felt']][$row['vaerdi']] =
            ($counts[$row['felt']][$row['vaerdi']] ?? 0) + (int) $row['n'];
    }
    $minutes = [];
    $rows = $db->prepare('SELECT m, n FROM minut WHERE m >= ? ORDER BY m');
    $rows->execute([intdiv($now, 60) - STATS_MINUTES + 1]);
    foreach ($rows->fetchAll(PDO::FETCH_NUM) as [$minute, $n]) {
        $minutes[] = [(int) $minute * 60, (int) $n];
    }
    return [['t' => $hour, 'taeller' => (object) $counts], $minutes];
}

function security_stats(): array
{
    $db = stats_db();
    if ($db === null) {
        return security_row(
            'statistik',
            null,
            'Statistikken starter, når et medlem låser op første gang',
        ) + ['mangler' => true];
    }
    $pk = stats_seal_closed($db, now());
    if ($pk === null) {
        return security_row('statistik', null, 'Statistikken har ingen nøgle endnu') + [
            'mangler' => true,
        ];
    }
    return security_row('statistik', true, 'Afsluttede timer er krypteret til holdets nøgle') + [
        'noegle' => b64u($pk),
    ];
}
