<?php
declare(strict_types=1);

require_once __DIR__ . '/clock.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate-limit.php';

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
        'CREATE TABLE IF NOT EXISTS samtykke (id TEXT NOT NULL, tid INTEGER NOT NULL, valg TEXT NOT NULL, version INTEGER NOT NULL)',
    );
    $db->exec('CREATE INDEX IF NOT EXISTS samtykke_tid ON samtykke (tid)');
    $db->exec('CREATE INDEX IF NOT EXISTS samtykke_id ON samtykke (id)');
    $db->exec('CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
    return $db;
}

function log_consent(string $id, string $choice, int $version): void
{
    $db = consent_database();
    $now = clock();
    transaction($db, function () use ($db, $id, $choice, $version, $now): void {
        $oldest = (int) strtotime('-' . CONSENT_KEPT_MONTHS . ' months', $now);
        query($db, 'DELETE FROM samtykke WHERE tid < ?', [$oldest]);
        query($db, 'DELETE FROM rl WHERE t < ?', [$now - DAY]);
        $codes = network_codes('samtykke', $now);
        if (!has_room_for_consent($db, $id, $codes, $now)) {
            return;
        }
        $sql = 'INSERT INTO samtykke (id, tid, valg, version) VALUES (?, ?, ?, ?)';
        query($db, $sql, [$id, $now, $choice, $version]);
        query($db, 'INSERT INTO rl (ip, t) VALUES (?, ?)', [$codes[0], $now]);
    });
}

/** @param array{string, string} $codes */
function has_room_for_consent(PDO $db, string $id, array $codes, int $now): bool
{
    $today = 'SELECT COUNT(*) FROM samtykke WHERE tid > ?';
    $own = 'SELECT COUNT(*) FROM samtykke WHERE id = ?';
    return requests_since($db, $codes, $now - DAY) < CONSENTS_PER_NETWORK &&
        query_int($db, $today, [$now - DAY]) < CONSENTS_PER_DAY &&
        query_int($db, $own, [$id]) < CONSENTS_PER_VISITOR;
}
