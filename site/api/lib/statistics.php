<?php
declare(strict_types=1);

require_once __DIR__ . '/clock.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/page-view.php';

const STATISTICS_VERSION = 1;
const VIEWS_PER_HOUR = 20000;
const VIEWS_PER_MINUTE = 400;
const FEATURES_PER_HOUR = 20000;
const OTHER_HOSTS_PER_HOUR = 20;
const HOURS_KEPT_SECONDS = 400 * DAY;
const DAYS_KEPT_MONTHS = 25;
const MINUTES_KEPT = 60;
const SEAL_BLOCK = 256;

/**
 * Studio makes the database, so until then there is nothing to count in.
 *
 * @param PageView $view
 */
function count_page_view(array $view): void
{
    $file = data_folder() . '/stat.sqlite';
    $counters = view_counters($view);
    if (!is_file($file) || $counters === []) {
        return;
    }
    $db = open_statistics($file);
    $publicKey = statistics_key($db);
    if ($publicKey === null) {
        return;
    }
    $now = clock();
    $hour = intdiv($now, HOUR) * HOUR;
    transaction($db, function () use ($db, $counters, $hour, $now): void {
        $isView = in_array('side', array_column($counters, 0), true);
        if ($isView ? has_room_for_view($db, $hour, $now) : has_room_for_features($db, $hour)) {
            add_to_counters($db, $counters, $hour, $now);
        }
        forget_old_statistics($db, $hour, $now);
    });
    seal_past_hours($db, $publicKey, $hour);
}

function open_statistics(string $file): PDO
{
    return connect($file, ['busy_timeout = 50', 'secure_delete = ON']);
}

function expire_statistics(int $now): void
{
    $db = open_statistics(data_folder() . '/stat.sqlite');
    if (database_version($db) === STATISTICS_VERSION) {
        forget_old_statistics($db, intdiv($now, HOUR) * HOUR, $now);
    }
}

function statistics_key(PDO $db): ?string
{
    if (database_version($db) !== STATISTICS_VERSION) {
        return null;
    }
    $key = query_row($db, 'SELECT pk FROM noegle WHERE id = 1')['pk'] ?? null;
    return is_string($key) && strlen($key) === SODIUM_CRYPTO_SCALARMULT_BYTES ? $key : null;
}

/** @param list<array{string, string}> $counters */
function add_to_counters(PDO $db, array $counters, int $hour, int $now): void
{
    foreach ($counters as [$field, $value]) {
        if ($field === OTHER_SOURCE && !has_room_for_host($db, $value, $hour)) {
            $value = 'flere';
        }
        query(
            $db,
            'INSERT INTO taeller (t, felt, vaerdi, n)
             VALUES (?, ?, ?, 1)
             ON CONFLICT (t, felt, vaerdi) DO UPDATE SET n = n + 1',
            [$hour, $field, $value],
        );
        if ($field === 'side') {
            $minute =
                'INSERT INTO minut (m, n) VALUES (?, 1) ON CONFLICT (m) DO UPDATE SET n = n + 1';
            query($db, $minute, [intdiv($now, 60)]);
        }
    }
}

/** Only the numbers that are kept anyway are looked at, so nothing more is known about a visitor. */
function has_room_for_view(PDO $db, int $hour, int $now): bool
{
    $minute = 'SELECT n FROM minut WHERE m = ?';
    return counted_in_hour($db, 'side', $hour) < VIEWS_PER_HOUR &&
        query_int($db, $minute, [intdiv($now, 60)]) < VIEWS_PER_MINUTE;
}

function has_room_for_features(PDO $db, int $hour): bool
{
    return counted_in_hour($db, 'brug', $hour) < FEATURES_PER_HOUR;
}

function counted_in_hour(PDO $db, string $field, int $hour): int
{
    $sql = 'SELECT COALESCE(SUM(n), 0) FROM taeller WHERE t = ? AND felt = ?';
    return query_int($db, $sql, [$hour, $field]);
}

function has_room_for_host(PDO $db, string $host, int $hour): bool
{
    $hosts = "SELECT COUNT(*) FROM taeller WHERE t = ? AND felt = 'andet'";
    return query_int($db, "$hosts AND vaerdi = ?", [$hour, $host]) > 0 ||
        query_int($db, $hosts, [$hour]) < OTHER_HOSTS_PER_HOUR;
}

function forget_old_statistics(PDO $db, int $hour, int $now): void
{
    $firstDay = date('Y-m-d', (int) strtotime('-' . DAYS_KEPT_MONTHS . ' months', $now));
    query($db, 'DELETE FROM time WHERE t < ?', [$hour - HOURS_KEPT_SECONDS]);
    query($db, 'DELETE FROM minut WHERE m < ?', [intdiv($now, 60) - MINUTES_KEPT]);
    query($db, 'DELETE FROM dag WHERE dag < ?', [$firstDay]);
}

function seal_past_hours(PDO $db, string $publicKey, int $hour): void
{
    if (query_row($db, 'SELECT 1 FROM taeller WHERE t < ? LIMIT 1', [$hour]) === null) {
        return;
    }
    try {
        transaction($db, function () use ($db, $publicKey, $hour): void {
            $rows = query($db, 'SELECT t, felt, vaerdi, n FROM taeller WHERE t < ? ORDER BY t', [
                $hour,
            ]);
            $hours = [];
            foreach ($rows->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $hours[(int) $row['t']][$row['felt']][$row['vaerdi']] = (int) $row['n'];
            }
            $insert = $db->prepare('INSERT INTO time (t, boks) VALUES (?, ?)');
            foreach ($hours as $time => $counts) {
                $insert->bindValue(1, $time, PDO::PARAM_INT);
                $insert->bindValue(2, seal_hour($publicKey, $time, $counts), PDO::PARAM_LOB);
                $insert->execute();
            }
            query($db, 'DELETE FROM taeller WHERE t < ?', [$hour]);
        });
    } catch (Throwable $error) {
        log_failure($error);
    }
}

/**
 * Padded to whole blocks, so that the size of the box says little about the traffic.
 *
 * @param array<string, array<string, int>> $counts field => value => count
 */
function seal_hour(string $publicKey, int $hour, array $counts): string
{
    $private = random_bytes(SODIUM_CRYPTO_SCALARMULT_SCALARBYTES);
    $ephemeral = sodium_crypto_scalarmult_base($private);
    $shared = sodium_crypto_scalarmult($private, $publicKey);
    sodium_memzero($private);
    $key = hash_hkdf('sha256', $shared, 32, 'bmo-stat/v1', $ephemeral . $publicKey);
    sodium_memzero($shared);
    $json = json_encode(
        ['v' => STATISTICS_VERSION, 't' => $hour, 'taeller' => $counts],
        JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
    );
    $json .= str_repeat(' ', SEAL_BLOCK - (strlen($json) % SEAL_BLOCK));
    $iv = random_bytes(12);
    $tag = '';
    $box = openssl_encrypt(
        $json,
        'aes-256-gcm',
        $key,
        OPENSSL_RAW_DATA,
        $iv,
        $tag,
        "bmo-stat/v1|$hour",
        16,
    );
    sodium_memzero($key);
    if ($box === false) {
        throw new RuntimeException('an hour could not be sealed');
    }
    return chr(STATISTICS_VERSION) . $ephemeral . $iv . $box . $tag;
}
