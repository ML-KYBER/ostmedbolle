<?php
declare(strict_types=1);

require_once __DIR__ . '/proof-of-work.php';
require_once __DIR__ . '/rate-limit.php';

const SIGNUPS_PER_HOUR = 10;
const SIGNUPS_PER_DAY = 30;
const CONFIRMATIONS_PER_DAY = 300;
const RESEND_AFTER = DAY;
const CONSENT_TEXT = '2026-12-05b';

function newsletter_database(): PDO
{
    return open_database('nyhed', 2, function (PDO $db): void {
        $db->exec(
            'CREATE TABLE IF NOT EXISTS tilmeldt (
                noegle TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                tid INTEGER NOT NULL,
                samtykke TEXT NOT NULL,
                kode TEXT NOT NULL UNIQUE,
                sendt INTEGER NOT NULL,
                navn TEXT
            )',
        );
        $columns = query($db, 'PRAGMA table_info(tilmeldt)')->fetchAll(PDO::FETCH_COLUMN, 1);
        if (!in_array('navn', $columns, true)) {
            $db->exec('ALTER TABLE tilmeldt ADD COLUMN navn TEXT');
        }
        $db->exec('CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
    });
}

/** @return string|null the code for leaving again, when a confirmation is due */
function sign_up(PDO $db, string $email, string $name, string $nonce, int $now): ?string
{
    return transaction($db, function () use ($db, $email, $name, $nonce, $now): ?string {
        limit_signups($db, $now);
        spend_challenge($db, $nonce, $now);
        $key = strtolower($email);
        $row = query_row($db, 'SELECT kode, sendt FROM tilmeldt WHERE noegle = ?', [$key]);
        if ($row === null) {
            $code = bin2hex(random_bytes(24));
            query(
                $db,
                'INSERT INTO tilmeldt (noegle, email, tid, samtykke, kode, sendt, navn)
                 VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$key, $email, $now, CONSENT_TEXT, $code, $now, $name],
            );
            return $code;
        }
        if ($now - (int) $row['sendt'] < RESEND_AFTER) {
            return null;
        }
        query($db, 'UPDATE tilmeldt SET sendt = ? WHERE noegle = ?', [$now, $key]);
        return $row['kode'];
    });
}

function limit_signups(PDO $db, int $now): void
{
    $codes = network_codes('nyhed', $now);
    forget_spent_challenges($db, $now);
    limit_network($db, $codes, $now, SIGNUPS_PER_HOUR, SIGNUPS_PER_DAY);
    query($db, 'INSERT INTO rl (ip, t) VALUES (?, ?)', [$codes[0], $now]);
}

/** Past the total of the day people are still signed up, so nobody can close the list for the others. */
function may_send(PDO $db): bool
{
    return query_int($db, 'SELECT COUNT(*) FROM rl') <= CONFIRMATIONS_PER_DAY;
}

function mark_unsent(PDO $db, string $email): void
{
    query($db, 'UPDATE tilmeldt SET sendt = 0 WHERE noegle = ?', [strtolower($email)]);
}

function leave(PDO $db, string $code): void
{
    query($db, 'DELETE FROM tilmeldt WHERE kode = ?', [$code]);
}
