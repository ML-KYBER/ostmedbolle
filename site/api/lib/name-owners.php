<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/name-rules.php';
require_once __DIR__ . '/score-list.php';
require_once __DIR__ . '/visitor.php';

const NAMES_PER_KEY = 3;
const NEW_NAMES_PER_DAY = 20;
const WRONG_KEYS = 10;
const WRONG_KEY_SECONDS = 600;
const NAME_LIFE_SECONDS = 31536000;
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function names_database(): PDO
{
    return open_database('navne', 1, function (PDO $db): void {
        $db->exec(
            'CREATE TABLE IF NOT EXISTS navne (
                id INTEGER PRIMARY KEY,
                fold TEXT NOT NULL UNIQUE,
                navn TEXT NOT NULL,
                kode TEXT NOT NULL,
                oprettet INTEGER NOT NULL,
                sidst INTEGER NOT NULL
            )',
        );
        $db->exec('CREATE INDEX IF NOT EXISTS navne_kode ON navne (kode)');
        $db->exec('CREATE INDEX IF NOT EXISTS navne_sidst ON navne (sidst)');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS nye (
                net TEXT NOT NULL,
                dag TEXT NOT NULL,
                antal INTEGER NOT NULL,
                PRIMARY KEY (net, dag)
            )',
        );
        $db->exec('CREATE TABLE IF NOT EXISTS fejl (net TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS fejl_net ON fejl (net, t)');
        $db->exec('CREATE TABLE IF NOT EXISTS drift (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    });
}

function key_clean(mixed $key): ?string
{
    if (!is_string($key)) {
        return null;
    }
    $key = strtoupper(str_replace(['-', ' '], '', $key));
    return strlen($key) === 16 && strspn($key, KEY_ALPHABET) === 16 ? $key : null;
}

function key_hash(string $key): string
{
    return keyed_hash("bmo-navn-v1|$key");
}

/** @return array<string, mixed>|null */
function name_owner(PDO $db, string $fold): ?array
{
    return query_row($db, 'SELECT * FROM navne WHERE fold = ?', [$fold]);
}

/** @return array<string, string> fold => name, the oldest first */
function names_of(PDO $db, string $owner): array
{
    $sql = 'SELECT fold, navn FROM navne WHERE kode = ? ORDER BY oprettet, id';
    return query($db, $sql, [$owner])->fetchAll(PDO::FETCH_KEY_PAIR);
}

/**
 * @param list<string> $folds
 * @return array<string, string> fold => name
 */
function owned_names(PDO $db, array $folds): array
{
    $folds = array_values(array_unique($folds));
    if (!$folds) {
        return [];
    }
    $places = implode(',', array_fill(0, count($folds), '?'));
    $rows = query($db, "SELECT fold, navn FROM navne WHERE fold IN ($places)", $folds);
    return $rows->fetchAll(PDO::FETCH_KEY_PAIR);
}

function check_name(PDO $db, string $name, string $owner): void
{
    $row = name_owner($db, name_fold($name));
    if ($row !== null) {
        if (!hash_equals($row['kode'], $owner)) {
            refuse(400, 'optaget');
        }
        return;
    }
    if (count(names_of($db, $owner)) >= NAMES_PER_KEY) {
        refuse(400, 'graense');
    }
    $today = date('Y-m-d');
    query($db, 'DELETE FROM nye WHERE dag <> ?', [$today]);
    $sql = 'SELECT antal FROM nye WHERE net = ? AND dag = ?';
    if (query_int($db, $sql, [names_network(), $today]) >= NEW_NAMES_PER_DAY) {
        refuse(429, 'rate');
    }
}

function claim_name(PDO $db, string $name, string $owner): void
{
    transaction($db, function () use ($db, $name, $owner): void {
        check_name($db, $name, $owner);
        $fold = name_fold($name);
        $now = time();
        if (name_owner($db, $fold) !== null) {
            query($db, 'UPDATE navne SET navn = ?, sidst = ? WHERE fold = ?', [$name, $now, $fold]);
            return;
        }
        query($db, 'INSERT INTO navne (fold, navn, kode, oprettet, sidst) VALUES (?, ?, ?, ?, ?)', [
            $fold,
            $name,
            $owner,
            $now,
            $now,
        ]);
        query(
            $db,
            'INSERT INTO nye (net, dag, antal)
             VALUES (?, ?, 1)
             ON CONFLICT (net, dag) DO UPDATE SET antal = antal + 1',
            [names_network(), date('Y-m-d')],
        );
    });
}

function names_network(): string
{
    return network_code('navn', date('Y-m-d'));
}

/** @return array{string, array<string, string>} */
function known_key(PDO $db, mixed $typed): array
{
    $key = key_clean($typed);
    if ($key === null) {
        refuse(400, 'kode');
    }
    query($db, 'DELETE FROM fejl WHERE t < ?', [time() - WRONG_KEY_SECONDS]);
    $wrong = query_int($db, 'SELECT COUNT(*) FROM fejl WHERE net = ?', [names_network()]);
    if ($wrong >= WRONG_KEYS) {
        refuse(429, 'rate');
    }
    $owner = key_hash($key);
    $names = names_of($db, $owner);
    return $names ? [$owner, $names] : refuse_wrong_key($db);
}

function refuse_wrong_key(PDO $db): never
{
    query($db, 'INSERT INTO fejl (net, t) VALUES (?, ?)', [names_network(), time()]);
    refuse(400, 'kode');
}

function join_names(PDO $db, string $owner, string $other): void
{
    transaction($db, function () use ($db, $owner, $other): void {
        if (count(names_of($db, $owner)) + count(names_of($db, $other)) > NAMES_PER_KEY) {
            refuse(400, 'graense');
        }
        query($db, 'UPDATE navne SET kode = ? WHERE kode = ?', [$owner, $other]);
    });
}

/**
 * @param array<mixed> $scores
 * @return array<mixed>
 */
function expire_names(PDO $db, array $scores, int $now): array
{
    $sql = "SELECT 1 FROM drift WHERE k = 'udloeb' AND v = ?";
    if (query_int($db, $sql, [date('Y-m-d', $now)]) === 1) {
        return $scores;
    }
    return expire_names_now($db, $scores, $now);
}

/**
 * @param array<mixed> $scores
 * @return array<mixed>
 */
function expire_names_now(PDO $db, array $scores, int $now): array
{
    $today = date('Y-m-d', $now);
    $yearAgo = $now - NAME_LIFE_SECONDS;
    $wrongKeysFrom = max($now - WRONG_KEY_SECONDS, strtotime($today));
    query($db, 'DELETE FROM navne WHERE sidst < ?', [$yearAgo]);
    query($db, 'DELETE FROM nye WHERE dag <> ?', [$today]);
    query($db, 'DELETE FROM fejl WHERE t < ?', [$wrongKeysFrom]);
    query(
        $db,
        "INSERT INTO drift (k, v) VALUES ('udloeb', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v",
        [$today],
    );
    $old = [];
    foreach (score_keys($scores) as $key) {
        foreach ($scores[$key] as $score) {
            if ($score['t'] < $yearAgo) {
                $old[] = name_fold($score['n']);
            }
        }
    }
    $owned = owned_names($db, $old);
    return scores_without(
        $scores,
        fn(array $score): bool => $score['t'] < $yearAgo && !isset($owned[name_fold($score['n'])]),
    );
}
