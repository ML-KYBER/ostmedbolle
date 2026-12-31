<?php
declare(strict_types=1);

require_once __DIR__ . '/challenges.php';
require_once __DIR__ . '/webauthn.php';

const PRF_INPUT = '7pK4VmyV3Sv-faTWlXfhhl3U-siLDPkmq8oEK9GU6xo';
const PASSKEY_ALGORITHMS = [-8, -7, -257];
const DEVICES = [
    'iPhone' => 'iPhone',
    'iPad' => 'iPad',
    'Android' => 'Android',
    'Macintosh' => 'Mac',
    'Windows' => 'Windows',
    'CrOS' => 'Chromebook',
    'Linux' => 'Linux',
];

/** @return list<array{type: string, id: mixed}> */
function passkey_descriptors(string $member): array
{
    $rows = db_rows('SELECT id, kid FROM passkey WHERE medlem = ? ORDER BY oprettet, id', [
        $member,
    ]);
    return array_map(
        static fn(array $row): array => [
            'type' => 'public-key',
            'id' => open_sealed('passkey', 'kid', $row['id'], $row['kid']),
        ],
        array_values($rows),
    );
}

/**
 * @param list<array{type: string, id: mixed}> $allow
 * @return Row
 */
function passkey_request(string $challenge, array $allow): array
{
    return [
        'challenge' => b64u($challenge),
        'rpId' => config('rp_id'),
        'userVerification' => 'required',
        'timeout' => 120000,
        'allowCredentials' => $allow,
        'extensions' => ['prf' => ['eval' => ['first' => PRF_INPUT]]],
    ];
}

/**
 * @param Person $person
 * @return Row
 */
function passkey_creation(string $challenge, array $person): array
{
    return [
        'rp' => ['id' => config('rp_id'), 'name' => 'BMO Studio'],
        'user' => [
            'id' => $person['handle'],
            'name' => $person['name'],
            'displayName' => $person['name'],
        ],
        'challenge' => b64u($challenge),
        'pubKeyCredParams' => array_map(
            static fn(int $alg): array => ['type' => 'public-key', 'alg' => $alg],
            PASSKEY_ALGORITHMS,
        ),
        'authenticatorSelection' => [
            'residentKey' => 'required',
            'userVerification' => 'required',
        ],
        'attestation' => 'none',
        'timeout' => 120000,
        'excludeCredentials' => passkey_descriptors($person['id']),
        'extensions' => ['prf' => ['eval' => ['first' => PRF_INPUT]]],
    ];
}

/**
 * The member an invitation is for. The first time it is opened, the member is made.
 *
 * @param Row $invitation
 * @return Person
 */
function invited_member(array $invitation): array
{
    return tx(static function () use ($invitation): array {
        $id = db_value('SELECT medlem FROM invitation WHERE id = ?', [$invitation['id']]);
        if (is_string($id)) {
            $row = db_row('SELECT navn, haandtag FROM medlem WHERE id = ?', [$id]) ?? [];
            return [
                'id' => $id,
                'handle' => open_sealed('medlem', 'haandtag', $id, $row['haandtag']),
                'name' => open_sealed('medlem', 'navn', $id, $row['navn']),
            ];
        }
        $name = open_sealed('invitation', 'navn', $invitation['id'], $invitation['navn']);
        $id = random_id();
        $handle = b64u(random_bytes(16));
        db_run(
            'INSERT INTO medlem (id, navn, haandtag, haandtag_h, oprettet) VALUES (?, ?, ?, ?, ?)',
            [
                $id,
                seal('medlem', 'navn', $id, $name),
                seal('medlem', 'haandtag', $id, $handle),
                lookup('haandtag', $handle),
                now(),
            ],
        );
        db_run('UPDATE invitation SET medlem = ? WHERE id = ? AND medlem IS NULL', [
            $id,
            $invitation['id'],
        ]);
        return ['id' => $id, 'handle' => $handle, 'name' => $name];
    });
}

/**
 * @param Registration $result
 * @return 'id'|'invit'|null why not
 */
function passkey_register(string $invitation, string $member, array $result, bool $prf): ?string
{
    $kid = b64u($result['credentialId']);
    $id = random_id();
    $device = device_name();
    $time = now();
    return tx(static function () use (
        $invitation,
        $member,
        $kid,
        $id,
        $device,
        $time,
        $result,
        $prf,
    ): ?string {
        if (db_exists('SELECT 1 FROM passkey WHERE kid_h = ?', [lookup('kid', $kid)])) {
            return 'id';
        }
        if (!is_member($member) || !invitation_spend($invitation, $member, $time)) {
            return 'invit';
        }
        db_run(
            'INSERT INTO passkey
                 (id, medlem, kid_h, kid, pk, alg, taeller, enhed, prf, synk, oprettet, brugt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $id,
                $member,
                lookup('kid', $kid),
                seal('passkey', 'kid', $id, $kid),
                seal('passkey', 'pk', $id, b64u($result['publicKey'])),
                $result['alg'],
                $result['counter'],
                seal('passkey', 'enhed', $id, $device),
                $prf ? 1 : 0,
                $result['backupState'] ? 1 : 0,
                $time,
                $time,
            ],
        );
        log_append('opret', $member, ['passkey' => $id, 'enhed' => $device]);
        session_begin($member, $id);
        return null;
    });
}

function invitation_spend(string $id, string $member, int $time): bool
{
    return db_run('UPDATE invitation SET brugt = ? WHERE id = ? AND medlem = ? AND brugt IS NULL', [
        $time,
        $id,
        $member,
    ])->rowCount() === 1;
}

/**
 * @param Row $answer
 * @param Session|null $session
 * @return ProvenPasskey
 */
function passkey_check(array $answer, string $kind, ?array $session): array
{
    $rawId = $answer['rawId'] ?? null;
    $kid = is_string($rawId) && preg_match('/^[A-Za-z0-9_-]{22,1364}$/D', $rawId) ? $rawId : null;
    if ($kid !== null) {
        limit('passkey', lookup('kid', $kid) . '|' . client_key(), 20, 600);
    }
    $member = $session['medlem'] ?? null;
    $challenge =
        challenge_take($answer, $kind, $session['id'] ?? null, null) ??
        fail_logged(422, 'ugyldig', 'udfordring', $member);
    $row = $kid === null ? null : passkey_find($kid);
    if ($row === null || ($member !== null && $row['medlem'] !== $member)) {
        fail_logged(422, 'ugyldig', 'ukendt', $member);
    }
    $detail = ['passkey' => $row['id']];
    try {
        $result = webauthn_verify_assertion(
            $answer,
            $challenge,
            config('origin'),
            config('rp_id'),
            b64u_decode((string) open_sealed('passkey', 'pk', $row['id'], $row['pk'])),
            (int) $row['alg'],
            (int) $row['taeller'],
        );
    } catch (WebAuthnError $error) {
        fail_logged(422, 'ugyldig', $error->getMessage(), $row['medlem'], $detail);
    }
    if (!hash_equals($row['haandtag_h'], lookup('haandtag', b64u($result['userHandle'])))) {
        fail_logged(422, 'ugyldig', 'haandtag', $row['medlem'], $detail);
    }
    return [
        'id' => $row['id'],
        'member' => $row['medlem'],
        'device' => open_sealed('passkey', 'enhed', $row['id'], $row['enhed']),
        'storedCount' => (int) $row['taeller'],
        'count' => $result['counter'],
        'synced' => $result['backupState'],
    ];
}

/** @return Row|null */
function passkey_find(string $kid): ?array
{
    return db_row(
        'SELECT p.id, p.medlem, p.pk, p.alg, p.taeller, p.enhed, m.haandtag_h
         FROM passkey p
         JOIN medlem m ON m.id = p.medlem
         WHERE p.kid_h = ? AND m.fjernet IS NULL',
        [lookup('kid', $kid)],
    );
}

/**
 * Moves the counter on and does the work in one transaction. If another request moved it in the
 * meantime, the passkey may have been copied.
 *
 * @param ProvenPasskey $passkey
 */
function passkey_use(array $passkey, callable $work): void
{
    $time = now();
    $moved = tx(static function () use ($passkey, $work, $time): bool {
        $updated = db_run(
            'UPDATE passkey SET taeller = ?, brugt = ?, synk = ? WHERE id = ? AND taeller = ?',
            [$passkey['count'], $time, $passkey['synced'], $passkey['id'], $passkey['storedCount']],
        )->rowCount();
        if ($updated !== 1) {
            return false;
        }
        $work();
        return true;
    });
    if (!$moved) {
        fail_logged(422, 'ugyldig', 'klon', $passkey['member'], ['passkey' => $passkey['id']]);
    }
}

function device_name(): string
{
    $agent = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    foreach (DEVICES as $sign => $name) {
        if (str_contains($agent, $sign)) {
            return $name;
        }
    }
    return 'Ukendt enhed';
}
