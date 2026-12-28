<?php
declare(strict_types=1);

require_once __DIR__ . '/proof-of-work.php';
require_once __DIR__ . '/rate-limit.php';

const SIGNUPS_PER_HOUR = 10;
const SIGNUPS_PER_DAY = 30;
const CONFIRMATIONS_PER_DAY = 300;
const RESEND_AFTER = DAY;
const CONFIRM_WITHIN = 2 * DAY;
const CONSENT_TEXT = '2026-12-28';

/** `tilmeldt` holds only people who have confirmed; whoever has not is in `venter`. */
function newsletter_database(): PDO
{
    return open_database('nyhed', 3, function (PDO $db): void {
        $db->exec(
            'CREATE TABLE IF NOT EXISTS tilmeldt (
                noegle TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                tid INTEGER NOT NULL,
                samtykke TEXT NOT NULL,
                kode TEXT NOT NULL UNIQUE,
                sendt INTEGER NOT NULL,
                navn TEXT,
                bevis TEXT
            )',
        );
        $columns = query($db, 'PRAGMA table_info(tilmeldt)')->fetchAll(PDO::FETCH_COLUMN, 1);
        foreach (array_diff(['navn', 'bevis'], $columns) as $missing) {
            $db->exec("ALTER TABLE tilmeldt ADD COLUMN $missing TEXT");
        }
        $db->exec(
            'CREATE TABLE IF NOT EXISTS venter (
                postkasse TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                navn TEXT NOT NULL,
                tid INTEGER NOT NULL,
                samtykke TEXT NOT NULL,
                bevis TEXT NOT NULL
            )',
        );
        $db->exec('CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
    });
}

function forget_unconfirmed(PDO $db, int $now): void
{
    query($db, 'DELETE FROM venter WHERE tid <= ?', [$now - CONFIRM_WITHIN]);
}

/** With a request of any kind, so an address nobody confirmed does not wait for the next sign-up. */
function expire_signups(int $now): void
{
    $db = newsletter_database();
    transaction($db, function () use ($db, $now): void {
        forget_unconfirmed($db, $now);
        forget_spent_challenges($db, $now);
        forget_requests($db, $now - DAY);
    });
}

/** @return string|null what the link in the mail has to carry, when a mail is due */
function sign_up(PDO $db, string $email, string $name, string $nonce, int $now): ?string
{
    return transaction($db, function () use ($db, $email, $name, $nonce, $now): ?string {
        limit_signups($db, $now);
        spend_challenge($db, $nonce, $now);
        $listed = 'SELECT 1 FROM tilmeldt WHERE noegle = ?';
        $asked = 'SELECT 1 FROM venter WHERE postkasse = ? AND tid > ?';
        $mailbox = mailbox($email);
        if (
            query_row($db, $listed, [strtolower($email)]) !== null ||
            query_row($db, $asked, [$mailbox, $now - RESEND_AFTER]) !== null
        ) {
            return null;
        }
        $token = bin2hex(random_bytes(24));
        query($db, 'DELETE FROM venter WHERE postkasse = ?', [$mailbox]);
        query(
            $db,
            'INSERT INTO venter (postkasse, email, navn, tid, samtykke, bevis)
             VALUES (?, ?, ?, ?, ?, ?)',
            [$mailbox, $email, $name, $now, CONSENT_TEXT, hash('sha256', $token)],
        );
        return $token;
    });
}

/** Mail to `name+anything@` lands with `name@`, so they share one mail a day. */
function mailbox(string $email): string
{
    return (string) preg_replace('/\+[^@]*@/', '@', strtolower($email));
}

/** Nobody can confirm without a mail, so a full day refuses everybody, whoever is on the list. */
function limit_signups(PDO $db, int $now): void
{
    $codes = network_codes('nyhed', $now);
    forget_spent_challenges($db, $now);
    limit_network($db, $codes, $now, SIGNUPS_PER_HOUR, SIGNUPS_PER_DAY);
    query($db, 'INSERT INTO rl (ip, t) VALUES (?, ?)', [$codes[0], $now]);
    if (query_int($db, 'SELECT COUNT(*) FROM rl') > CONFIRMATIONS_PER_DAY) {
        refuse(429, 'post');
    }
}

function forget_unsent(PDO $db, string $token): void
{
    query($db, 'DELETE FROM venter WHERE bevis = ?', [hash('sha256', $token)]);
}

/** @return string|null the code for leaving again; null when nobody waits for this link */
function confirm_signup(PDO $db, string $token, int $now): ?string
{
    return transaction($db, function () use ($db, $token, $now): ?string {
        $signup = signup_with($db, 'venter', $token);
        if ($signup === null) {
            return null;
        }
        $code = bin2hex(random_bytes(24));
        query(
            $db,
            'INSERT INTO tilmeldt (noegle, email, tid, samtykke, kode, sendt, navn, bevis)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                strtolower($signup['email']),
                $signup['email'],
                $now,
                $signup['samtykke'],
                $code,
                $signup['tid'],
                $signup['navn'],
                $signup['bevis'],
            ],
        );
        query($db, 'DELETE FROM venter WHERE postkasse = ?', [$signup['postkasse']]);
        return $code;
    });
}

/**
 * @param 'tilmeldt'|'venter' $table
 * @return array<string, mixed>|null
 */
function signup_with(PDO $db, string $table, string $token): ?array
{
    $hash = hash('sha256', $token);
    foreach (query($db, "SELECT * FROM $table")->fetchAll(PDO::FETCH_ASSOC) as $signup) {
        if (hash_equals($hash, (string) $signup['bevis'])) {
            return $signup;
        }
    }
    return null;
}

function leave(PDO $db, string $code): void
{
    query($db, 'DELETE FROM tilmeldt WHERE kode = ?', [$code]);
}
