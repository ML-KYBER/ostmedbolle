<?php
declare(strict_types=1);

const TEAM_KEYS_MAX = 255;

/** @return Team|null the key in use, or an older one by its number */
function team_keys(?int $nr = null): ?array
{
    $row =
        $nr === null
            ? db_row('SELECT nr, ed, ml FROM hold ORDER BY nr DESC LIMIT 1')
            : db_row('SELECT nr, ed, ml FROM hold WHERE nr = ?', [$nr]);
    if ($row === null) {
        return null;
    }
    $id = (string) $row['nr'];
    return [
        'nr' => (int) $row['nr'],
        'ed' => b64u_decode(open_sealed('hold', 'ed', $id, $row['ed'])),
        'ml' => b64u_decode(open_sealed('hold', 'ml', $id, $row['ml'])),
    ];
}

/**
 * Another member gave this device the key. What the browser says about itself counts for nothing.
 *
 * @param Session $session
 * @return int the number of the team's key, when this passkey holds it
 */
function require_team_key(array $session): int
{
    $current = db_value('SELECT MAX(nr) FROM hold');
    if ($current === null || team_key_of($session['passkey']) !== (int) $current) {
        fail(403, 'laast');
    }
    return (int) $current;
}

/** @return int the number of the key in use, 0 before the first one */
function team_key_now(): int
{
    return (int) db_value('SELECT MAX(nr) FROM hold');
}

/** @return int the highest number in the logbook. A lower one in use means that somebody went back */
function team_key_logged(): int
{
    $numbers = array_map(
        static fn(array $row): mixed => log_detail($row)['hold'] ?? null,
        db_rows("SELECT nr, tekst FROM logbog WHERE art = 'noegle'"),
    );
    return max([0, ...array_filter($numbers, is_int(...))]);
}

/** @return list<Row> the devices that can open the team's key, with their members */
function team_key_holders(): array
{
    return array_values(
        db_rows(
            'SELECT p.id, p.medlem
             FROM e2e e
             JOIN passkey p ON p.id = e.passkey
             WHERE e.hold IS NOT NULL AND e.hold_nr = (SELECT MAX(nr) FROM hold)',
        ),
    );
}

/** @return bool whether there is a key that no device has any more, so that a new one is needed */
function team_key_is_lost(): bool
{
    return team_key_now() > 0 && team_key_holders() === [];
}

function team_key_of(string $passkey): ?int
{
    $nr = db_value('SELECT hold_nr FROM e2e WHERE passkey = ? AND hold IS NOT NULL', [$passkey]);
    return $nr === false ? null : (int) $nr;
}

function require_team_signature(int $nr, string $message, string $signature): void
{
    $sealed = db_value('SELECT ed FROM hold WHERE nr = ?', [$nr]);
    $key = $sealed === false ? null : open_sealed('hold', 'ed', (string) $nr, $sealed);
    if (!is_string($key) || !ed25519_valid($signature, $message, b64u_decode($key))) {
        invalid_field('sig');
    }
}

/** The byte after the version is the number of the team key that sealed the box. */
function box_key(string $box): int
{
    return ord($box[1] ?? "\0");
}

/** A device that still has an older key is locked, and gets the new one when it is unlocked. */
function require_box_key(string $box, int $nr): void
{
    if (box_key($box) !== $nr) {
        fail(403, 'laast');
    }
}

/** @param Row $row */
function open_e2e(array $row, string $column, string $passkey): mixed
{
    return open_sealed('e2e', $column, $passkey, $row[$column]);
}

/** @return Row|null */
function device_keys(string $passkey): ?array
{
    $row = db_row('SELECT x, k, sk, hold, hold_nr, aftryk FROM e2e WHERE passkey = ?', [$passkey]);
    if ($row === null) {
        return null;
    }
    return [
        'x' => open_e2e($row, 'x', $passkey),
        'k' => open_e2e($row, 'k', $passkey),
        'sk' => open_e2e($row, 'sk', $passkey),
        'hold' => open_e2e($row, 'hold', $passkey),
        // The number stays after the key is handed back, for the day the device is removed.
        'hold_nr' => $row['hold'] === null ? null : (int) $row['hold_nr'],
        'aftryk' => open_e2e($row, 'aftryk', $passkey),
    ];
}

/** @return list<Row> the devices that have keys of their own but not the team's */
function devices_waiting(int $nr, string $self): array
{
    if ($nr === 0) {
        return [];
    }
    $rows = db_rows(
        'SELECT e.passkey, e.x, e.k, p.enhed, m.id AS medlem, m.navn
         FROM e2e e
         JOIN passkey p ON p.id = e.passkey
         JOIN medlem m ON m.id = p.medlem
         WHERE m.fjernet IS NULL AND e.passkey <> ? AND (e.hold IS NULL OR e.hold_nr <> ?)
         ORDER BY e.oprettet, e.passkey',
        [$self, $nr],
    );
    return array_map(
        static fn(array $row): array => [
            'passkey' => $row['passkey'],
            'navn' => open_sealed('medlem', 'navn', $row['medlem'], $row['navn']),
            'enhed' => open_sealed('passkey', 'enhed', $row['passkey'], $row['enhed']),
            'x' => open_e2e($row, 'x', $row['passkey']),
            'k' => open_e2e($row, 'k', $row['passkey']),
        ],
        array_values($rows),
    );
}

/**
 * @param Session $session
 * @param array{x: string, k: string, sk: string} $keys
 * @return bool false when the device has keys already
 */
function device_keys_save(array $session, array $keys): bool
{
    $self = $session['passkey'];
    $time = now();
    return tx(static function () use ($keys, $self, $time, $session): bool {
        if (db_exists('SELECT 1 FROM e2e WHERE passkey = ?', [$self])) {
            return false;
        }
        db_run('INSERT INTO e2e (passkey, x, k, sk, oprettet) VALUES (?, ?, ?, ?, ?)', [
            $self,
            seal('e2e', 'x', $self, $keys['x']),
            seal('e2e', 'k', $self, $keys['k']),
            seal('e2e', 'sk', $self, $keys['sk']),
            $time,
        ]);
        $print = hash('sha256', b64u_decode($keys['x']) . b64u_decode($keys['k']));
        log_append('noegle', $session['medlem'], [
            'passkey' => $self,
            'aftryk' => substr($print, 0, 16),
        ]);
        return true;
    });
}

/**
 * The first key of the team, or the next one when no device has the last one any more. What lies
 * under a lost key stays where it is, in case a device turns up again.
 *
 * @param Session $session
 * @param array{hold: string, ed: string, ml: string} $keys
 * @return int|'laast'|'optaget' the number of the new key, or why not
 */
function team_create(array $session, array $keys): int|string
{
    $self = $session['passkey'];
    $time = now();
    return tx(static function () use ($keys, $self, $session, $time): int|string {
        $nr = team_key_now() + 1;
        if (($nr > 1 && !team_key_is_lost()) || $nr > TEAM_KEYS_MAX) {
            return 'optaget';
        }
        if (!db_exists('SELECT 1 FROM e2e WHERE passkey = ?', [$self])) {
            return 'laast';
        }
        db_run('INSERT INTO hold (nr, ed, ml, medlem, oprettet) VALUES (?, ?, ?, ?, ?)', [
            $nr,
            seal('hold', 'ed', (string) $nr, $keys['ed']),
            seal('hold', 'ml', (string) $nr, $keys['ml']),
            $session['medlem'],
            $time,
        ]);
        db_run('UPDATE e2e SET hold = NULL, hold_nr = NULL, aftryk = NULL');
        db_run('UPDATE e2e SET hold = ?, hold_nr = ? WHERE passkey = ?', [
            seal('e2e', 'hold', $self, $keys['hold']),
            $nr,
            $self,
        ]);
        log_append('noegle', $session['medlem'], ['hold' => $nr, 'passkey' => $self]);
        return $nr;
    });
}

/**
 * Gives other devices the team's key, each in a box only that device can open.
 *
 * @param Session $session
 * @param array<string, string> $boxes by passkey
 * @return 'mangler'|'optaget'|null why not
 */
function team_key_give(array $session, int $nr, array $boxes): ?string
{
    return tx(static function () use ($boxes, $nr, $session): ?string {
        $devices = [];
        foreach ($boxes as $key => $box) {
            // As the key of an array an id of digits only has become a number.
            $passkey = (string) $key;
            $device = db_row(
                'SELECT e.hold, e.hold_nr, p.enhed, m.id AS medlem, m.navn
                 FROM e2e e
                 JOIN passkey p ON p.id = e.passkey
                 JOIN medlem m ON m.id = p.medlem
                 WHERE e.passkey = ? AND m.fjernet IS NULL',
                [$passkey],
            );
            if ($device === null) {
                return 'mangler';
            }
            if ($device['hold'] !== null && (int) $device['hold_nr'] === $nr) {
                return 'optaget';
            }
            $devices[] = ['passkey' => $passkey, 'boks' => $box] + $device;
        }
        foreach ($devices as $device) {
            $passkey = $device['passkey'];
            db_run('UPDATE e2e SET hold = ?, hold_nr = ? WHERE passkey = ?', [
                seal('e2e', 'hold', $passkey, $device['boks']),
                $nr,
                $passkey,
            ]);
            log_append('noegle', $session['medlem'], [
                'hold' => $nr,
                'passkey' => $passkey,
                'navn' => open_sealed('medlem', 'navn', $device['medlem'], $device['navn']),
                'enhed' => open_sealed('passkey', 'enhed', $passkey, $device['enhed']),
            ]);
        }
        return null;
    });
}

/**
 * A device hands back a key that is not the team's, unless it is the last one that has it.
 *
 * @param Session $session
 * @return 'optaget'|'rev'|null why not
 */
function team_key_return(array $session, int $nr): ?string
{
    $self = $session['passkey'];
    return tx(static function () use ($nr, $self, $session): ?string {
        $row = db_row(
            'SELECT e.hold_nr, p.enhed, m.id AS medlem, m.navn
             FROM e2e e
             JOIN passkey p ON p.id = e.passkey
             JOIN medlem m ON m.id = p.medlem
             WHERE e.passkey = ? AND e.hold IS NOT NULL',
            [$self],
        );
        if ($row === null || (int) $row['hold_nr'] !== $nr) {
            return 'rev';
        }
        $another = db_exists(
            'SELECT 1 FROM e2e WHERE passkey <> ? AND hold IS NOT NULL AND hold_nr = ?',
            [$self, $nr],
        );
        if (!$another) {
            return 'optaget';
        }
        db_run('UPDATE e2e SET hold = NULL WHERE passkey = ?', [$self]);
        log_append('noegle', $session['medlem'], [
            'hold' => $nr,
            'passkey' => $self,
            'navn' => open_sealed('medlem', 'navn', $row['medlem'], $row['navn']),
            'enhed' => open_sealed('passkey', 'enhed', $self, $row['enhed']),
            'retur' => true,
        ]);
        return null;
    });
}
