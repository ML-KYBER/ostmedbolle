<?php
declare(strict_types=1);

const SESSION_IDLE = 1800;
const SESSION_MAX = 43200;
const SESSION_TOUCH = 60;
const STEPUP_MAX = 300;
const SESSION_WRITES = 300;
const SESSION_WRITES_WINDOW = 300;

function session_cookie(string $value, int $maxAge): string
{
    $line =
        config('cookie') .
        '=' .
        $value .
        '; Max-Age=' .
        $maxAge .
        '; Path=/; HttpOnly; SameSite=Strict';
    return config('secure') ? $line . '; Secure' : $line;
}

function session_token(): ?string
{
    $token = $_COOKIE[config('cookie')] ?? null;
    return is_string($token) && preg_match('/^[A-Za-z0-9_-]{43}$/D', $token) ? $token : null;
}

function session_create(string $member, string $passkey): string
{
    $token = b64u(random_bytes(32));
    $time = now();
    tx(
        static fn() => db_run(
            'INSERT INTO session (id, h, medlem, passkey, oprettet, "set", trin)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            [random_id(), lookup('session', $token), $member, $passkey, $time, $time, $time],
        ),
    );
    return $token;
}

function session_begin(string $member, string $passkey): void
{
    $old = session_token();
    $token = tx(static function () use ($old, $member, $passkey): string {
        if ($old !== null) {
            db_run('DELETE FROM session WHERE h = ?', [lookup('session', $old)]);
        }
        return session_create($member, $passkey);
    });
    header('Set-Cookie: ' . session_cookie($token, SESSION_MAX), false);
    $_COOKIE[config('cookie')] = $token;
}

/** @return Session|null */
function session_current(): ?array
{
    $token = session_token();
    if ($token === null) {
        return null;
    }
    $row = db_row(
        'SELECT s.id, s.medlem, s.passkey, s.oprettet, s."set" AS sidst, s.trin
         FROM session s
         JOIN medlem m ON m.id = s.medlem
         JOIN passkey p ON p.id = s.passkey AND p.medlem = s.medlem
         WHERE s.h = ? AND m.fjernet IS NULL',
        [lookup('session', $token)],
    );
    if ($row === null) {
        return null;
    }
    $time = now();
    if ($time - $row['sidst'] > SESSION_IDLE || $time - $row['oprettet'] > SESSION_MAX) {
        tx(static fn() => db_run('DELETE FROM session WHERE id = ?', [$row['id']]));
        return null;
    }
    if ($time - $row['sidst'] >= SESSION_TOUCH) {
        tx(static fn() => db_run('UPDATE session SET "set" = ? WHERE id = ?', [$time, $row['id']]));
        $row['sidst'] = $time;
    }
    return [
        'id' => $row['id'],
        'medlem' => $row['medlem'],
        'passkey' => $row['passkey'],
        'oprettet' => $row['oprettet'],
        'set' => $row['sidst'],
        'trin' => $row['trin'],
        'udloeber' => min($row['sidst'] + SESSION_IDLE, $row['oprettet'] + SESSION_MAX),
    ];
}

/** @return Session */
function session_require(): array
{
    $session = session_current();
    if ($session === null) {
        fail(401, 'ind');
    }
    return $session;
}

function stepup_mark(): void
{
    $session = session_require();
    tx(static fn() => db_run('UPDATE session SET trin = ? WHERE id = ?', [now(), $session['id']]));
}

function stepup_require(): void
{
    $session = session_require();
    if (now() - $session['trin'] > STEPUP_MAX) {
        fail(403, 'trin');
    }
}

function session_end(): void
{
    $token = session_token();
    if ($token !== null) {
        tx(static fn() => db_run('DELETE FROM session WHERE h = ?', [lookup('session', $token)]));
    }
    header('Set-Cookie: ' . session_cookie('', 0), false);
    unset($_COOKIE[config('cookie')]);
}
