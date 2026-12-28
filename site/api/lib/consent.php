<?php
declare(strict_types=1);

require_once __DIR__ . '/clock.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/visitor.php';

const CONSENT_KEPT_MONTHS = 25;
const CONSENTS_PER_DAY = 20000;
const CONSENTS_PER_NETWORK = 100;
const CONSENTS_PER_VISITOR = 10;

function consent_database(): PDO
{
    $file = data_folder() . '/samtykke.sqlite';
    $new = !is_file($file);
    $db = connect($file, []);
    if ($new) {
        @chmod($file, 0600);
    }
    $db->exec('PRAGMA busy_timeout = 50');
    $db->exec('PRAGMA secure_delete = ON');
    $db->exec(
        'CREATE TABLE IF NOT EXISTS samtykke (
            id TEXT NOT NULL,
            tid INTEGER NOT NULL,
            valg TEXT NOT NULL,
            version INTEGER NOT NULL
        )',
    );
    $db->exec('CREATE INDEX IF NOT EXISTS samtykke_tid ON samtykke (tid)');
    $db->exec('CREATE INDEX IF NOT EXISTS samtykke_id ON samtykke (id)');
    $db->exec(
        'CREATE TABLE IF NOT EXISTS netvaerk (
            net TEXT PRIMARY KEY,
            dag TEXT NOT NULL,
            antal INTEGER NOT NULL
        ) WITHOUT ROWID',
    );
    return $db;
}

function log_consent(string $id, string $choice, int $version): void
{
    $db = consent_database();
    $now = clock();
    transaction($db, function () use ($db, $id, $choice, $version, $now): void {
        forget_consents($db, $now);
        $today = date('Y-m-d', $now);
        $network = network_code('samtykke', $today);
        query($db, 'DELETE FROM netvaerk WHERE dag <> ?', [$today]);
        if (!has_room_for_consent($db, $id, $network, $now)) {
            return;
        }
        $sql = 'INSERT INTO samtykke (id, tid, valg, version) VALUES (?, ?, ?, ?)';
        query($db, $sql, [$id, $now, $choice, $version]);
        count_consent($db, $network, $today);
    });
}

function expire_consents(int $now): void
{
    forget_consents(consent_database(), $now);
}

function forget_consents(PDO $db, int $now): void
{
    $oldest = (int) strtotime('-' . CONSENT_KEPT_MONTHS . ' months', $now);
    query($db, 'DELETE FROM samtykke WHERE tid < ?', [$oldest]);
}

function has_room_for_consent(PDO $db, string $id, string $network, int $now): bool
{
    $answers = 'SELECT COUNT(*) FROM samtykke WHERE tid > ?';
    $own = 'SELECT COUNT(*) FROM samtykke WHERE id = ?';
    $sameNetwork = 'SELECT antal FROM netvaerk WHERE net = ?';
    return query_int($db, $sameNetwork, [$network]) < CONSENTS_PER_NETWORK &&
        query_int($db, $answers, [$now - DAY]) < CONSENTS_PER_DAY &&
        query_int($db, $own, [$id]) < CONSENTS_PER_VISITOR;
}

/** Only the day and a count, in no order, so that a network cannot be held up against an answer. */
function count_consent(PDO $db, string $network, string $today): void
{
    query(
        $db,
        'INSERT INTO netvaerk (net, dag, antal)
         VALUES (?, ?, 1)
         ON CONFLICT (net) DO UPDATE SET antal = antal + 1',
        [$network, $today],
    );
}
