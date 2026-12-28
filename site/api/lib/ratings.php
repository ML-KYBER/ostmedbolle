<?php
declare(strict_types=1);

require_once __DIR__ . '/proof-of-work.php';
require_once __DIR__ . '/rate-limit.php';

const RATINGS_SHOWN_FROM = 5;
const RATINGS_PER_HOUR = 30;
const RATINGS_PER_DAY = 100;
const RATINGS_PER_PLACE_A_DAY = 10;
const NEW_RATINGS_PER_PLACE_A_DAY = 12;
const NEW_RATINGS_PER_DAY = 200;
const NEW_RATINGS_PER_NETWORK = 2;
const RATING_TRACE_DAYS = 30;

function ratings_database(): PDO
{
    return open_database('bedom', 3, function (PDO $db, int $found): void {
        $db->exec(
            'CREATE TABLE IF NOT EXISTS bedom (
                ejer TEXT PRIMARY KEY,
                sted TEXT NOT NULL,
                bolle INTEGER NOT NULL,
                ost INTEGER NOT NULL,
                smor INTEGER NOT NULL,
                kaffe INTEGER,
                sodt INTEGER,
                pris INTEGER,
                bmo REAL NOT NULL,
                kit REAL,
                dag TEXT NOT NULL,
                oprettet TEXT NOT NULL
            )',
        );
        if ($found === 1) {
            $db->exec("ALTER TABLE bedom ADD COLUMN oprettet TEXT NOT NULL DEFAULT ''");
            $db->exec('UPDATE bedom SET oprettet = dag');
        }
        $db->exec('CREATE INDEX IF NOT EXISTS bedom_sted ON bedom (sted)');
        $db->exec('CREATE INDEX IF NOT EXISTS bedom_ny ON bedom (oprettet)');
        $db->exec('CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS rl (
                ip TEXT NOT NULL,
                sted TEXT NOT NULL,
                t INTEGER NOT NULL
            )',
        );
        $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
        hide_trace_times($db);
    });
}

/** Until version 3 a trace lay beside its rating: the next row, with the time to the second. */
function hide_trace_times(PDO $db): void
{
    transaction($db, function () use ($db): void {
        $columns = query($db, 'PRAGMA table_info(spor)')->fetchAll(PDO::FETCH_COLUMN, 1);
        $traces = [];
        if (in_array('t', $columns, true)) {
            foreach (query($db, 'SELECT nogle, t FROM spor')->fetchAll(PDO::FETCH_NUM) as $row) {
                $traces[] = [$row[0], trace_day($row[0], day_number((int) $row[1]))];
            }
            $db->exec('DROP TABLE spor');
        }
        $db->exec('CREATE TABLE IF NOT EXISTS spor (nogle TEXT NOT NULL, dag INTEGER NOT NULL)');
        if ($traces) {
            write_traces($db, $traces);
        }
    });
}

function day_number(int $time): int
{
    return (int) date('Ymd', $time);
}

/**
 * Hides a day, or finds it again. On a day with one new rating the date alone would tell which
 * rating a trace came with, so it can only be read with the key of the server.
 */
function trace_day(string $code, int $day): int
{
    return $day ^ (int) hexdec(substr(keyed_hash("bedom-spor-dag|$code"), 0, 8));
}

/** @return list<array{string, int}> code and hidden day */
function current_traces(PDO $db, int $now): array
{
    $over = day_number($now - RATING_TRACE_DAYS * DAY);
    $traces = [];
    foreach (query($db, 'SELECT nogle, dag FROM spor')->fetchAll(PDO::FETCH_NUM) as [$code, $day]) {
        if (trace_day($code, (int) $day) > $over) {
            $traces[] = [$code, (int) $day];
        }
    }
    return $traces;
}

/**
 * All of them each time and in the order of the codes, so the file does not show which came last.
 *
 * @param list<array{string, int}> $traces
 */
function write_traces(PDO $db, array $traces): void
{
    sort($traces);
    $db->exec('DELETE FROM spor');
    $insert = $db->prepare('INSERT INTO spor (nogle, dag) VALUES (?, ?)');
    foreach ($traces as $trace) {
        $insert->execute($trace);
    }
}

function forget_traces(PDO $db, int $now): void
{
    $current = current_traces($db, $now);
    if (count($current) < query_int($db, 'SELECT COUNT(*) FROM spor')) {
        write_traces($db, $current);
    }
}

/** @return array<mixed> */
function rated_places(): array
{
    $published = read_json(data_folder() . '/studio/afledt/steder.json');
    $places = $published ?: read_json(dirname(__DIR__) . '/steder.json');
    if (!$places) {
        refuse(500, 'server');
    }
    return $places + (read_json(dirname(__DIR__) . '/flere.json') ?? []);
}

/** @return array<string, array{int, float|null}> */
function all_scores(): array
{
    $scores = [];
    foreach (query(ratings_database(), 'SELECT sted, bmo FROM bedom') as $row) {
        $scores[$row['sted']][] = (float) $row['bmo'];
    }
    return array_map(trimmed_average(...), $scores);
}

/** @return array{int, float|null} */
function place_score(PDO $db, string $place): array
{
    $scores = query($db, 'SELECT bmo FROM bedom WHERE sted = ?', [$place]);
    return trimmed_average(array_map(floatval(...), $scores->fetchAll(PDO::FETCH_COLUMN)));
}

/**
 * @param array<float> $scores
 * @return array{int, float|null}
 */
function trimmed_average(array $scores): array
{
    $count = count($scores);
    if ($count < RATINGS_SHOWN_FROM) {
        return [$count, null];
    }
    sort($scores);
    $cut = intdiv($count, 5);
    $middle = array_slice($scores, $cut, $count - 2 * $cut);
    return [$count, round(array_sum($middle) / count($middle), 1)];
}

function rating_owner(string $device, string $place): string
{
    return keyed_hash("bedom-ejer|$device|$place");
}

function has_rated(string $device, string $place): bool
{
    $sql = 'SELECT 1 FROM bedom WHERE ejer = ?';
    return query_row(ratings_database(), $sql, [rating_owner($device, $place)]) !== null;
}

/** @return array{slettet: bool, folk: array{int, float|null}} */
function remove_rating(string $device, string $place, int $now): array
{
    $db = ratings_database();
    $removed = transaction($db, function () use ($db, $device, $place, $now): bool {
        limit_ratings($db, $place, $now);
        $sql = 'DELETE FROM bedom WHERE ejer = ?';
        return query($db, $sql, [rating_owner($device, $place)])->rowCount() > 0;
    });
    return ['slettet' => $removed, 'folk' => place_score($db, $place)];
}

/**
 * @param array{bolle: int, ost: int, smor: int, kaffe: int|null, sodt: int|null} $grades
 * @return array{bmo: float|int, kit: float|int|null, folk: array{int, float|null}}
 */
function save_rating(
    string $device,
    string $place,
    array $grades,
    ?int $price,
    string $nonce,
    int $now,
): array {
    $db = ratings_database();
    $score = bun_score($grades);
    $coffeeScore = coffee_score($grades);
    $row = [...array_values($grades), $price, $score, $coffeeScore, date('Y-m-d', $now)];
    transaction($db, function () use ($db, $device, $place, $nonce, $now, $row): void {
        limit_ratings($db, $place, $now);
        spend_challenge($db, $nonce, $now);
        $owner = rating_owner($device, $place);
        if (query_row($db, 'SELECT sted FROM bedom WHERE ejer = ?', [$owner]) === null) {
            limit_new_ratings($db, $place, $now);
        }
        query(
            $db,
            'INSERT INTO bedom (
                 ejer, sted, bolle, ost, smor, kaffe, sodt, pris, bmo, kit, dag, oprettet
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (ejer) DO UPDATE SET
                 bolle = excluded.bolle, ost = excluded.ost, smor = excluded.smor,
                 kaffe = excluded.kaffe, sodt = excluded.sodt, pris = excluded.pris,
                 bmo = excluded.bmo, kit = excluded.kit, dag = excluded.dag',
            [$owner, $place, ...$row, date('Y-m-d', $now)],
        );
    });
    return ['bmo' => $score, 'kit' => $coffeeScore, 'folk' => place_score($db, $place)];
}

/** @param array{bolle: int, ost: int, smor: int, ...} $grades */
function bun_score(array $grades): float|int
{
    ['bolle' => $bun, 'ost' => $cheese, 'smor' => $butter] = $grades;
    $spread = max($bun, $cheese, $butter) - min($bun, $cheese, $butter);
    $points = 2 * (3 * $bun + 2 * $cheese + $butter) - $spread;
    return intdiv(10 * $points + 6, 12) / 10;
}

/** @param array{bolle: int, ost: int, smor: int, kaffe: int|null, sodt: int|null} $grades */
function coffee_score(array $grades): float|int|null
{
    ['bolle' => $bun, 'ost' => $cheese, 'smor' => $butter] = $grades;
    ['kaffe' => $coffee, 'sodt' => $cake] = $grades;
    if ($coffee === null || $cake === null) {
        return null;
    }
    $spread =
        max($bun, $cheese, $butter, $coffee, $cake) - min($bun, $cheese, $butter, $coffee, $cake);
    $points = 2 * (3 * $bun + 2 * $cheese + 2 * $cake + $butter + $coffee) - $spread;
    return intdiv(10 * $points + 9, 18) / 10;
}

function expire_ratings(int $now): void
{
    $db = ratings_database();
    transaction($db, function () use ($db, $now): void {
        forget_spent_challenges($db, $now);
        forget_requests($db, $now - DAY);
        forget_traces($db, $now);
    });
}

function limit_ratings(PDO $db, string $place, int $now): void
{
    $codes = network_codes('bedom', $now);
    forget_spent_challenges($db, $now);
    limit_network($db, $codes, $now, RATINGS_PER_HOUR, RATINGS_PER_DAY);
    $here = query_int($db, 'SELECT COUNT(*) FROM rl WHERE ip IN (?, ?) AND sted = ? AND t > ?', [
        ...$codes,
        $place,
        $now - DAY,
    ]);
    if ($here >= RATINGS_PER_PLACE_A_DAY) {
        refuse(429, 'rate');
    }
    query($db, 'INSERT INTO rl (ip, sted, t) VALUES (?, ?, ?)', [$codes[0], $place, $now]);
}

function limit_new_ratings(PDO $db, string $place, int $now): void
{
    $today = date('Y-m-d', $now);
    $here = 'SELECT COUNT(*) FROM bedom WHERE oprettet = ? AND sted = ?';
    if (
        query_int($db, 'SELECT COUNT(*) FROM bedom WHERE oprettet = ?', [$today]) >=
            NEW_RATINGS_PER_DAY ||
        query_int($db, $here, [$today, $place]) >= NEW_RATINGS_PER_PLACE_A_DAY
    ) {
        refuse(429, 'travlt');
    }
    $trace = substr(keyed_hash('bedom-spor|' . client_network() . "|$place"), 0, 32);
    $traces = current_traces($db, $now);
    $before = array_filter($traces, fn(array $other): bool => $other[0] === $trace);
    if (count($before) >= NEW_RATINGS_PER_NETWORK) {
        refuse(429, 'igen');
    }
    write_traces($db, [...$traces, [$trace, trace_day($trace, day_number($now))]]);
}
