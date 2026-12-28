<?php
declare(strict_types=1);

require_once __DIR__ . '/proof-of-work.php';
require_once __DIR__ . '/rate-limit.php';

const VOTES_TO_WIN = 10;
const VOTE_WINNERS_SHOWN = 5;
const VOTE_REQUESTS_PER_HOUR = 30;
const VOTE_REQUESTS_PER_DAY = 100;
const VOTES_PER_DAY = 1000;
const VOTES_PER_PLACE_A_DAY = 60;
const VOTES_PER_NETWORK = 3;

function votes_database(): PDO
{
    return open_database('stem', 1, function (PDO $db): void {
        $db->exec(
            'CREATE TABLE IF NOT EXISTS stemme (
                runde TEXT NOT NULL,
                ejer TEXT NOT NULL,
                sted TEXT NOT NULL,
                tid INTEGER NOT NULL,
                dag TEXT NOT NULL,
                PRIMARY KEY (runde, ejer)
            )',
        );
        $db->exec('CREATE INDEX IF NOT EXISTS stemme_sted ON stemme (runde, sted, dag)');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS resultat (
                runde TEXT NOT NULL,
                sted TEXT NOT NULL,
                stemmer INTEGER NOT NULL,
                plads INTEGER NOT NULL,
                PRIMARY KEY (runde, sted)
            )',
        );
        $db->exec('CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS spor (
                runde TEXT NOT NULL,
                nogle TEXT NOT NULL,
                antal INTEGER NOT NULL,
                PRIMARY KEY (runde, nogle)
            )',
        );
    });
}

/** @return array{string, int} */
function vote_round(int $now): array
{
    return [date('Y-m', $now), (int) strtotime(date('Y-m-t', $now) . ' 20:00:00')];
}

/** @return array<mixed> */
function vote_candidates(): array
{
    $candidates = read_json(dirname(__DIR__) . '/kandidater.json');
    if (!$candidates) {
        refuse(500, 'server');
    }
    $reviewed = read_json(data_folder() . '/studio/afledt/anmeldt.json') ?? [];
    return array_diff_key($candidates, $reviewed);
}

function vote_owner(string $device, string $round): string
{
    return keyed_hash("stem-ejer|$device|$round");
}

function close_rounds(PDO $db, int $now): void
{
    [$current, $end] = vote_round($now);
    $rounds = query($db, 'SELECT DISTINCT runde FROM stemme')->fetchAll(PDO::FETCH_COLUMN);
    foreach ($rounds as $round) {
        if ($round === $current && $now < $end) {
            continue;
        }
        transaction($db, function () use ($db, $round): void {
            foreach (count_votes($db, $round) as $i => [$place, $votes]) {
                query(
                    $db,
                    'INSERT OR IGNORE INTO resultat (runde, sted, stemmer, plads) VALUES (?, ?, ?, ?)',
                    [$round, $place, $votes, $i + 1],
                );
            }
            query($db, 'DELETE FROM stemme WHERE runde = ?', [$round]);
            query($db, 'DELETE FROM spor WHERE runde = ?', [$round]);
        });
    }
}

/** After the closing time every code goes, also when nobody has a vote left to count. */
function expire_votes(int $now): void
{
    $db = votes_database();
    close_rounds($db, $now);
    [$round, $end] = vote_round($now);
    $isOpen = $now < $end;
    $firstDay = (int) strtotime("$round-01");
    transaction($db, function () use ($db, $now, $round, $isOpen, $firstDay): void {
        forget_spent_challenges($db, $now);
        forget_requests($db, $isOpen ? max($now - DAY, $firstDay) : $now + 1);
        query($db, 'DELETE FROM spor WHERE runde <> ?', [$isOpen ? $round : '']);
    });
}

/** @return list<array{string, int}> */
function count_votes(PDO $db, string $round): array
{
    $sql =
        'SELECT sted, COUNT(*) n FROM stemme WHERE runde = ? GROUP BY sted ORDER BY n DESC, MAX(tid) ASC';
    return place_counts(query($db, $sql, [$round]));
}

/** @return list<array{string, int}> */
function place_counts(PDOStatement $rows): array
{
    $counts = [];
    foreach ($rows->fetchAll(PDO::FETCH_NUM) as [$place, $votes]) {
        $counts[] = [$place, (int) $votes];
    }
    return $counts;
}

/** @return array<string, mixed> */
function vote_state(PDO $db, int $now): array
{
    [$round, $end] = vote_round($now);
    return [
        'runde' => $round,
        'slut' => $end,
        'aaben' => $now < $end,
        'nu' => $now,
        'stemmer' => count_votes($db, $round),
        'min' => VOTES_TO_WIN,
        'forrige' => last_result($db),
    ];
}

/** @return array{runde: string, top: list<array{string, int}>}|null */
function last_result(PDO $db): ?array
{
    $last = query_row($db, 'SELECT runde FROM resultat ORDER BY runde DESC LIMIT 1');
    if ($last === null) {
        return null;
    }
    $sql = 'SELECT sted, stemmer FROM resultat WHERE runde = ? ORDER BY plads LIMIT ?';
    return [
        'runde' => $last['runde'],
        'top' => place_counts(query($db, $sql, [$last['runde'], VOTE_WINNERS_SHOWN])),
    ];
}

/** @return array<string, mixed> */
function current_vote(int $now): array
{
    $db = votes_database();
    close_rounds($db, $now);
    return vote_state($db, $now);
}

/** @return array<string, mixed> */
function save_vote(string $device, string $place, string $nonce, int $now): array
{
    [$round] = vote_round($now);
    $owner = vote_owner($device, $round);
    $db = votes_database();
    close_rounds($db, $now);
    transaction($db, function () use ($db, $round, $owner, $place, $nonce, $now): void {
        limit_votes($db, $now);
        spend_challenge($db, $nonce, $now);
        $sql = 'SELECT sted FROM stemme WHERE runde = ? AND ejer = ?';
        $before = query_row($db, $sql, [$round, $owner])['sted'] ?? null;
        if ($before === $place) {
            return;
        }
        limit_new_votes($db, $round, $place, $before === null, $now);
        query(
            $db,
            'INSERT INTO stemme (runde, ejer, sted, tid, dag)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (runde, ejer) DO UPDATE SET
                 sted = excluded.sted, tid = excluded.tid, dag = excluded.dag',
            [$round, $owner, $place, $now, date('Y-m-d', $now)],
        );
    });
    return vote_state($db, $now) + ['din' => $place];
}

/** @return array<string, mixed> */
function remove_vote(string $device, int $now): array
{
    [$round] = vote_round($now);
    $db = votes_database();
    close_rounds($db, $now);
    transaction($db, function () use ($db, $device, $round, $now): void {
        limit_votes($db, $now);
        $sql = 'DELETE FROM stemme WHERE runde = ? AND ejer = ?';
        query($db, $sql, [$round, vote_owner($device, $round)]);
    });
    return vote_state($db, $now) + ['din' => null];
}

function limit_votes(PDO $db, int $now): void
{
    $codes = network_codes('stem', $now);
    forget_spent_challenges($db, $now);
    limit_network($db, $codes, $now, VOTE_REQUESTS_PER_HOUR, VOTE_REQUESTS_PER_DAY);
    query($db, 'INSERT INTO rl (ip, t) VALUES (?, ?)', [$codes[0], $now]);
}

function limit_new_votes(PDO $db, string $round, string $place, bool $first, int $now): void
{
    $today = [$round, date('Y-m-d', $now)];
    $all = 'SELECT COUNT(*) FROM stemme WHERE runde = ? AND dag = ?';
    if (
        ($first && query_int($db, $all, $today) >= VOTES_PER_DAY) ||
        query_int($db, "$all AND sted = ?", [...$today, $place]) >= VOTES_PER_PLACE_A_DAY
    ) {
        refuse(429, 'travlt');
    }
    $trace = substr(keyed_hash('stem-spor|' . client_network() . "|$place"), 0, 32);
    $sql = 'SELECT antal FROM spor WHERE runde = ? AND nogle = ?';
    if (query_int($db, $sql, [$round, $trace]) >= VOTES_PER_NETWORK) {
        refuse(429, 'igen');
    }
    query(
        $db,
        'INSERT INTO spor (runde, nogle, antal)
         VALUES (?, ?, 1)
         ON CONFLICT (runde, nogle) DO UPDATE SET antal = antal + 1',
        [$round, $trace],
    );
}
