<?php
declare(strict_types=1);

require_once __DIR__ . '/team-rotation.php';

const INVITATION_SECONDS = 86400;

function fold_name(string $name): string
{
    return function_exists('mb_strtolower') ? mb_strtolower($name, 'UTF-8') : strtolower($name);
}

/** @return array<string, string> by member, also those who have left */
function member_names(): array
{
    $names = [];
    foreach (db_rows('SELECT id, navn FROM medlem') as $row) {
        $names[$row['id']] = open_sealed('medlem', 'navn', $row['id'], $row['navn']);
    }
    return $names;
}

/** @return array<int, array{id: string, navn: string, oprettet: int}> */
function member_list(): array
{
    return array_map(
        static fn(array $row): array => [
            'id' => $row['id'],
            'navn' => open_sealed('medlem', 'navn', $row['id'], $row['navn']),
            'oprettet' => $row['oprettet'],
        ],
        db_rows(
            'SELECT id, navn, oprettet FROM medlem WHERE fjernet IS NULL ORDER BY oprettet, id',
        ),
    );
}

/** @return list<array{id: string, navn: string, oprettet: int}> */
function members_named(string $name): array
{
    return array_values(
        array_filter(
            member_list(),
            static fn(array $member): bool => fold_name($member['navn']) === fold_name($name),
        ),
    );
}

/** @return array<int, array{id: string, navn: string, prf: bool, synk: bool, brugt: int|null}> */
function member_devices(string $member): array
{
    return array_map(
        static fn(array $row): array => [
            'id' => $row['id'],
            'navn' => open_sealed('passkey', 'enhed', $row['id'], $row['enhed']),
            'prf' => (bool) $row['prf'],
            'synk' => (bool) $row['synk'],
            'brugt' => $row['brugt'],
        ],
        db_rows(
            'SELECT id, enhed, prf, synk, brugt FROM passkey WHERE medlem = ? ORDER BY oprettet, id',
            [$member],
        ),
    );
}

/** @return array<int, Invitation> */
function invitations_waiting(): array
{
    return array_map(
        static fn(array $row): array => [
            'id' => $row['id'],
            'navn' => open_sealed('invitation', 'navn', $row['id'], $row['navn']),
            'medlem' => $row['medlem'],
            'udloeber' => $row['udloeber'],
        ],
        db_rows(
            'SELECT id, navn, medlem, udloeber
             FROM invitation
             WHERE brugt IS NULL AND udloeber > ?
             ORDER BY udloeber, id',
            [now()],
        ),
    );
}

/** @return list<Invitation> those with this name that nobody has opened */
function invitations_unopened(string $name): array
{
    return array_values(
        array_filter(
            invitations_waiting(),
            static fn(array $invitation): bool => $invitation['medlem'] === null &&
                fold_name($invitation['navn']) === fold_name($name),
        ),
    );
}

/** @return list<Invitation> */
function invitations_of(string $member): array
{
    return array_values(
        array_filter(
            invitations_waiting(),
            static fn(array $invitation): bool => $invitation['medlem'] === $member,
        ),
    );
}

/**
 * @param list<Invitation> $replace the ones that stop working
 * @return string the code for the link
 */
function invitation_create(string $name, ?string $member, array $replace): string
{
    $code = b64u(random_bytes(32));
    $id = random_id();
    $time = now();
    tx(static function () use ($code, $id, $time, $name, $member, $replace): void {
        db_run('DELETE FROM invitation WHERE brugt IS NULL AND udloeber <= ?', [$time]);
        invitations_delete($replace);
        db_run(
            'INSERT INTO invitation (id, kode_h, navn, medlem, udloeber) VALUES (?, ?, ?, ?, ?)',
            [
                $id,
                lookup('kode', $code),
                seal('invitation', 'navn', $id, $name),
                $member,
                $time + INVITATION_SECONDS,
            ],
        );
        log_append('invit', null, ['navn' => $name, 'enhed' => $member !== null]);
    });
    return $code;
}

/** @param list<Invitation> $invitations */
function invitations_delete(array $invitations): int
{
    $count = 0;
    foreach ($invitations as $invitation) {
        $count += db_run('DELETE FROM invitation WHERE id = ? AND brugt IS NULL', [
            $invitation['id'],
        ])->rowCount();
    }
    return $count;
}

/**
 * @param list<Invitation> $invitations
 * @return array{passkeys: int, invitations: int, hadTeamKey: bool} what is gone
 */
function member_remove(string $member, string $name, array $invitations): array
{
    return tx(static function () use ($member, $name, $invitations): array {
        $hadTeamKey = team_key_leaves('medlem', $member);
        $dropped = invitations_delete($invitations);
        db_run('UPDATE medlem SET fjernet = ? WHERE id = ? AND fjernet IS NULL', [now(), $member]);
        $sessions = db_run('DELETE FROM session WHERE medlem = ?', [$member])->rowCount();
        $passkeys = db_run('DELETE FROM passkey WHERE medlem = ?', [$member])->rowCount();
        db_run('DELETE FROM invitation WHERE medlem = ? AND brugt IS NULL', [$member]);
        log_append('fjern', null, [
            'navn' => $name,
            'passkeys' => $passkeys,
            'sessioner' => $sessions,
            'invitationer' => $dropped,
        ]);
        return [
            'passkeys' => $passkeys,
            'invitations' => $dropped,
            'hadTeamKey' => $hadTeamKey,
        ];
    });
}

/** @param list<Invitation> $invitations */
function invitations_withdraw(string $name, array $invitations): int
{
    return tx(static function () use ($name, $invitations): int {
        $dropped = invitations_delete($invitations);
        log_append('fjern', null, ['navn' => $name, 'invitationer' => $dropped]);
        return $dropped;
    });
}

/** @return array{name: string, device: string, left: int, hadTeamKey: bool}|null */
function passkey_remove(string $id): ?array
{
    $row = db_row(
        'SELECT p.medlem, p.enhed, m.navn FROM passkey p JOIN medlem m ON m.id = p.medlem WHERE p.id = ?',
        [$id],
    );
    if ($row === null) {
        return null;
    }
    $name = open_sealed('medlem', 'navn', $row['medlem'], $row['navn']);
    $device = open_sealed('passkey', 'enhed', $id, $row['enhed']);
    $hadTeamKey = false;
    $left = tx(static function () use ($id, $row, $name, $device, &$hadTeamKey): int {
        $hadTeamKey = team_key_leaves('id', $id);
        db_run('DELETE FROM session WHERE passkey = ?', [$id]);
        db_run('DELETE FROM passkey WHERE id = ?', [$id]);
        log_append('fjern', null, ['navn' => $name, 'passkey' => $id, 'enhed' => $device]);
        return db_int('SELECT COUNT(*) FROM passkey WHERE medlem = ?', [$row['medlem']]);
    });
    return ['name' => $name, 'device' => $device, 'left' => $left, 'hadTeamKey' => $hadTeamKey];
}
