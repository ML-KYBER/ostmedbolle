<?php
declare(strict_types=1);

const CHALLENGE_SECONDS = 120;

/** @return Row|null the invitation, while it can still be used */
function invitation_open(mixed $code): ?array
{
    if (!is_string($code) || !preg_match('/^[A-Za-z0-9_-]{43}$/D', $code)) {
        return null;
    }
    $row = db_row('SELECT id, navn, medlem, udloeber, brugt FROM invitation WHERE kode_h = ?', [
        lookup('kode', $code),
    ]);
    if ($row === null || $row['brugt'] !== null || $row['udloeber'] <= now()) {
        return null;
    }
    return $row['medlem'] === null || is_member($row['medlem']) ? $row : null;
}

function is_member(string $id): bool
{
    return db_exists('SELECT 1 FROM medlem WHERE id = ? AND fjernet IS NULL', [$id]);
}

function challenge_new(string $kind, ?string $session, ?string $invitation): string
{
    $challenge = random_bytes(32);
    $time = now();
    tx(static function () use ($challenge, $kind, $session, $invitation, $time): void {
        db_run('DELETE FROM udfordring WHERE udloeber <= ?', [$time]);
        db_run(
            'INSERT INTO udfordring (id, h, art, session, invitation, udloeber) VALUES (?, ?, ?, ?, ?, ?)',
            [
                random_id(),
                lookup('udfordring', b64u($challenge)),
                $kind,
                $session,
                $invitation,
                $time + CHALLENGE_SECONDS,
            ],
        );
    });
    return $challenge;
}

/**
 * A challenge works once: it is deleted before it is looked at.
 *
 * @param Row $answer
 */
function challenge_take(array $answer, string $kind, ?string $session, ?string $invitation): ?string
{
    try {
        $challenge = webauthn_client_challenge($answer);
    } catch (WebAuthnError) {
        return null;
    }
    if (strlen($challenge) !== 32) {
        return null;
    }
    $row = tx(static function () use ($challenge): ?array {
        $row = db_row('SELECT id, art, session, invitation, udloeber FROM udfordring WHERE h = ?', [
            lookup('udfordring', b64u($challenge)),
        ]);
        if ($row !== null) {
            db_run('DELETE FROM udfordring WHERE id = ?', [$row['id']]);
        }
        return $row;
    });
    $isOurs =
        $row !== null &&
        $row['art'] === $kind &&
        $row['session'] === $session &&
        $row['invitation'] === $invitation &&
        $row['udloeber'] > now();
    return $isOurs ? $challenge : null;
}
