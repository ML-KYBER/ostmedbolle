<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/webauthn.php';

$prfInput = '7pK4VmyV3Sv-faTWlXfhhl3U-siLDPkmq8oEK9GU6xo';
$algorithms = [-8, -7, -257];

$refuse = static function (
    int $status,
    string $code,
    string $reason,
    ?string $member = null,
    array $detail = [],
): never {
    tx(static fn() => log_append('afvist', $member, ['grund' => $reason] + $detail));
    fail($status, $code);
};

$answer = static function (array $body): array {
    $value = $body['svar'] ?? null;
    if (!is_array($value) || $value === [] || array_is_list($value)) {
        fail(400, 'format');
    }
    $extensions = $value['clientExtensionResults'] ?? [];
    if (
        !is_array($extensions) ||
        (is_array($extensions['prf'] ?? null) && array_key_exists('results', $extensions['prf']))
    ) {
        fail(400, 'format');
    }
    return $value;
};

$invitation = static function (mixed $code): ?array {
    if (!is_string($code) || !preg_match('/^[A-Za-z0-9_-]{43}$/D', $code)) {
        return null;
    }
    $row = db_run('SELECT id, navn, medlem, udloeber, brugt FROM invitation WHERE kode_h = ?', [
        lookup('kode', $code),
    ])->fetch();
    if ($row === false || $row['brugt'] !== null || $row['udloeber'] <= now()) {
        return null;
    }
    if (
        $row['medlem'] !== null &&
        db_run('SELECT 1 FROM medlem WHERE id = ? AND fjernet IS NULL', [
            $row['medlem'],
        ])->fetchColumn() === false
    ) {
        return null;
    }
    return $row;
};

$challengeNew = static function (string $kind, ?string $session, ?string $invitation): string {
    $raw = random_bytes(32);
    $time = now();
    tx(static function () use ($raw, $kind, $session, $invitation, $time): void {
        db_run('DELETE FROM udfordring WHERE udloeber <= ?', [$time]);
        db_run(
            'INSERT INTO udfordring (id, h, art, session, invitation, udloeber) VALUES (?, ?, ?, ?, ?, ?)',
            [
                random_id(),
                lookup('udfordring', b64u($raw)),
                $kind,
                $session,
                $invitation,
                $time + 120,
            ],
        );
    });
    return $raw;
};

$challengeTake = static function (
    array $answer,
    string $kind,
    ?string $session,
    ?string $invitation,
): ?string {
    try {
        $raw = webauthn_client_challenge($answer);
    } catch (WebAuthnError) {
        return null;
    }
    if (strlen($raw) !== 32) {
        return null;
    }
    $row = tx(static function () use ($raw): array|false {
        $row = db_run('SELECT id, art, session, invitation, udloeber FROM udfordring WHERE h = ?', [
            lookup('udfordring', b64u($raw)),
        ])->fetch();
        if ($row !== false) {
            db_run('DELETE FROM udfordring WHERE id = ?', [$row['id']]);
        }
        return $row;
    });
    if (
        $row === false ||
        $row['art'] !== $kind ||
        $row['session'] !== $session ||
        $row['invitation'] !== $invitation ||
        $row['udloeber'] <= now()
    ) {
        return null;
    }
    return $raw;
};

$credentials = static function (string $member): array {
    $list = [];
    foreach (
        db_run('SELECT id, kid FROM passkey WHERE medlem = ? ORDER BY oprettet, id', [
            $member,
        ])->fetchAll()
        as $row
    ) {
        $list[] = [
            'type' => 'public-key',
            'id' => open_sealed('passkey', 'kid', $row['id'], $row['kid']),
        ];
    }
    return $list;
};

$requestOptions = static fn(string $challenge, array $allow): array => [
    'challenge' => b64u($challenge),
    'rpId' => config('rp_id'),
    'userVerification' => 'required',
    'timeout' => 120000,
    'allowCredentials' => $allow,
    'extensions' => ['prf' => ['eval' => ['first' => $prfInput]]],
];

$me = static function (): array {
    $session = session_current();
    if ($session === null) {
        return ['inde' => false];
    }
    $name = db_run('SELECT navn FROM medlem WHERE id = ?', [$session['medlem']])->fetchColumn();
    $prf = db_run('SELECT prf FROM passkey WHERE id = ?', [$session['passkey']])->fetchColumn();
    return [
        'inde' => true,
        'medlem' => [
            'id' => $session['medlem'],
            'navn' => open_sealed('medlem', 'navn', $session['medlem'], $name),
        ],
        'passkey' => ['id' => $session['passkey'], 'prf' => (int) $prf === 1],
        'trin' => max(0, now() - $session['trin']),
        'udloeber' => $session['udloeber'],
    ];
};

$device = static function (): string {
    $agent = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    foreach (
        [
            'iPhone' => 'iPhone',
            'iPad' => 'iPad',
            'Android' => 'Android',
            'Macintosh' => 'Mac',
            'Windows' => 'Windows',
            'CrOS' => 'Chromebook',
            'Linux' => 'Linux',
        ]
        as $needle => $label
    ) {
        if (str_contains($agent, $needle)) {
            return $label;
        }
    }
    return 'Ukendt enhed';
};

$assertion = static function (array $answer, string $kind, ?array $session) use (
    $challengeTake,
    $refuse,
): array {
    $rawId = $answer['rawId'] ?? null;
    $kidHash =
        is_string($rawId) && preg_match('/^[A-Za-z0-9_-]{22,1364}$/D', $rawId)
            ? lookup('kid', $rawId)
            : null;
    if ($kidHash !== null) {
        limit('passkey', $kidHash . '|' . client_key(), 5, 600);
    }
    $member = $session['medlem'] ?? null;
    $challenge =
        $challengeTake($answer, $kind, $session['id'] ?? null, null) ??
        $refuse(422, 'ugyldig', 'udfordring', $member);
    $row =
        $kidHash === null
            ? false
            : db_run(
                'SELECT p.id, p.medlem, p.pk, p.alg, p.taeller, p.enhed, m.haandtag_h FROM passkey p JOIN medlem m ON m.id = p.medlem WHERE p.kid_h = ? AND m.fjernet IS NULL',
                [$kidHash],
            )->fetch();
    if ($row === false || ($member !== null && $row['medlem'] !== $member)) {
        $refuse(422, 'ugyldig', 'ukendt', $member);
    }
    $detail = ['passkey' => $row['id']];
    try {
        $publicKey = b64u_decode((string) open_sealed('passkey', 'pk', $row['id'], $row['pk']));
        $result = webauthn_verify_assertion(
            $answer,
            $challenge,
            config('origin'),
            config('rp_id'),
            $publicKey,
            (int) $row['alg'],
            (int) $row['taeller'],
        );
    } catch (WebAuthnError $error) {
        $refuse(422, 'ugyldig', $error->getMessage(), $row['medlem'], $detail);
    }
    if (!hash_equals($row['haandtag_h'], lookup('haandtag', b64u($result['userHandle'])))) {
        $refuse(422, 'ugyldig', 'haandtag', $row['medlem'], $detail);
    }
    return [
        'passkey' => $row['id'],
        'medlem' => $row['medlem'],
        'enhed' => open_sealed('passkey', 'enhed', $row['id'], $row['enhed']),
        'taeller' => (int) $row['taeller'],
        'result' => $result,
    ];
};

$use = static function (array $checked, callable $then) use ($refuse): void {
    $time = now();
    $done = tx(static function () use ($checked, $then, $time): bool {
        $updated = db_run(
            'UPDATE passkey SET taeller = ?, brugt = ?, synk = ? WHERE id = ? AND taeller = ?',
            [
                $checked['result']['counter'],
                $time,
                (int) $checked['result']['backupState'],
                $checked['passkey'],
                $checked['taeller'],
            ],
        )->rowCount();
        if ($updated !== 1) {
            return false;
        }
        $then();
        return true;
    });
    if (!$done) {
        $refuse(422, 'ugyldig', 'klon', $checked['medlem'], ['passkey' => $checked['passkey']]);
    }
};

return [
    'mig' => [
        'method' => 'GET',
        'needs' => null,
        'limit' => null,
        'run' => static fn(array $body, ?array $session): array => $me(),
    ],
    'invit-se' => [
        'method' => 'POST',
        'needs' => null,
        'limit' => ['invit-se', 10, 3600],
        'run' => static function (array $body, ?array $session) use ($invitation, $refuse): array {
            $row = $invitation($body['kode'] ?? null) ?? $refuse(404, 'mangler', 'invit');
            return ['navn' => open_sealed('invitation', 'navn', $row['id'], $row['navn'])];
        },
    ],
    'opret-start' => [
        'method' => 'POST',
        'needs' => null,
        'limit' => ['opret-start', 10, 3600],
        'run' => static function (array $body, ?array $session) use (
            $invitation,
            $refuse,
            $challengeNew,
            $credentials,
            $prfInput,
            $algorithms,
        ): array {
            $row = $invitation($body['kode'] ?? null) ?? $refuse(404, 'mangler', 'invit');
            [$member, $handle, $name] = tx(static function () use ($row): array {
                $current = db_run('SELECT medlem FROM invitation WHERE id = ?', [
                    $row['id'],
                ])->fetchColumn();
                if (is_string($current)) {
                    $person = db_run('SELECT navn, haandtag FROM medlem WHERE id = ?', [
                        $current,
                    ])->fetch();
                    return [
                        $current,
                        open_sealed('medlem', 'haandtag', $current, $person['haandtag']),
                        open_sealed('medlem', 'navn', $current, $person['navn']),
                    ];
                }
                $name = open_sealed('invitation', 'navn', $row['id'], $row['navn']);
                $member = random_id();
                $handle = b64u(random_bytes(16));
                db_run(
                    'INSERT INTO medlem (id, navn, haandtag, haandtag_h, oprettet) VALUES (?, ?, ?, ?, ?)',
                    [
                        $member,
                        seal('medlem', 'navn', $member, $name),
                        seal('medlem', 'haandtag', $member, $handle),
                        lookup('haandtag', $handle),
                        now(),
                    ],
                );
                db_run('UPDATE invitation SET medlem = ? WHERE id = ? AND medlem IS NULL', [
                    $member,
                    $row['id'],
                ]);
                return [$member, $handle, $name];
            });
            $challenge = $challengeNew('opret', null, $row['id']);
            return [
                'valg' => [
                    'rp' => ['id' => config('rp_id'), 'name' => 'BMO Studio'],
                    'user' => ['id' => $handle, 'name' => $name, 'displayName' => $name],
                    'challenge' => b64u($challenge),
                    'pubKeyCredParams' => array_map(
                        static fn(int $alg): array => ['type' => 'public-key', 'alg' => $alg],
                        $algorithms,
                    ),
                    'authenticatorSelection' => [
                        'residentKey' => 'required',
                        'userVerification' => 'required',
                    ],
                    'attestation' => 'none',
                    'timeout' => 120000,
                    'excludeCredentials' => $credentials($member),
                    'extensions' => ['prf' => ['eval' => ['first' => $prfInput]]],
                ],
            ];
        },
    ],
    'opret-slut' => [
        'method' => 'POST',
        'needs' => null,
        'limit' => ['opret-slut', 10, 3600],
        'run' => static function (array $body, ?array $session) use (
            $answer,
            $invitation,
            $refuse,
            $challengeTake,
            $device,
            $me,
            $algorithms,
        ): array {
            $svar = $answer($body);
            $prf = $body['prf'] ?? null;
            if (!is_bool($prf)) {
                fail(400, 'format');
            }
            $row = $invitation($body['kode'] ?? null) ?? $refuse(404, 'mangler', 'invit');
            $challenge =
                $challengeTake($svar, 'opret', null, $row['id']) ??
                $refuse(422, 'ugyldig', 'udfordring', $row['medlem']);
            $member = $row['medlem'] ?? $refuse(422, 'ugyldig', 'udfordring');
            try {
                $result = webauthn_verify_registration(
                    $svar,
                    $challenge,
                    config('origin'),
                    config('rp_id'),
                );
            } catch (WebAuthnError $error) {
                $refuse(422, 'ugyldig', $error->getMessage(), $member);
            }
            if (!in_array($result['alg'], $algorithms, true)) {
                $refuse(422, 'ugyldig', 'alg', $member);
            }
            $kid = b64u($result['credentialId']);
            $passkey = random_id();
            $label = $device();
            $time = now();
            $outcome = tx(static function () use (
                $row,
                $member,
                $kid,
                $passkey,
                $label,
                $time,
                $result,
                $prf,
            ): string {
                if (
                    db_run('SELECT 1 FROM passkey WHERE kid_h = ?', [
                        lookup('kid', $kid),
                    ])->fetchColumn() !== false
                ) {
                    return 'id';
                }
                if (
                    db_run('SELECT 1 FROM medlem WHERE id = ? AND fjernet IS NULL', [
                        $member,
                    ])->fetchColumn() === false ||
                    db_run(
                        'UPDATE invitation SET brugt = ? WHERE id = ? AND medlem = ? AND brugt IS NULL',
                        [$time, $row['id'], $member],
                    )->rowCount() !== 1
                ) {
                    return 'invit';
                }
                db_run(
                    'INSERT INTO passkey (id, medlem, kid_h, kid, pk, alg, taeller, enhed, prf, synk, oprettet, brugt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                        $passkey,
                        $member,
                        lookup('kid', $kid),
                        seal('passkey', 'kid', $passkey, $kid),
                        seal('passkey', 'pk', $passkey, b64u($result['publicKey'])),
                        $result['alg'],
                        $result['counter'],
                        seal('passkey', 'enhed', $passkey, $label),
                        $prf ? 1 : 0,
                        $result['backupState'] ? 1 : 0,
                        $time,
                        $time,
                    ],
                );
                log_append('opret', $member, ['passkey' => $passkey, 'enhed' => $label]);
                session_begin($member, $passkey);
                return 'ok';
            });
            if ($outcome === 'id') {
                $refuse(422, 'ugyldig', 'id', $member);
            }
            if ($outcome === 'invit') {
                $refuse(404, 'mangler', 'invit', $member);
            }
            return $me();
        },
    ],
    'ind-start' => [
        'method' => 'POST',
        'needs' => null,
        'limit' => ['ind-start', 10, 600],
        'run' => static fn(array $body, ?array $session): array => [
            'valg' => $requestOptions($challengeNew('ind', null, null), []),
        ],
    ],
    'ind-slut' => [
        'method' => 'POST',
        'needs' => null,
        'limit' => ['ind-slut', 10, 600],
        'run' => static function (array $body, ?array $session) use (
            $answer,
            $assertion,
            $use,
            $me,
        ): array {
            $checked = $assertion($answer($body), 'ind', null);
            $use($checked, static function () use ($checked): void {
                log_append('ind', $checked['medlem'], [
                    'passkey' => $checked['passkey'],
                    'enhed' => $checked['enhed'],
                ]);
                session_begin($checked['medlem'], $checked['passkey']);
            });
            return $me();
        },
    ],
    'trin-start' => [
        'method' => 'POST',
        'needs' => 'session',
        'limit' => ['trin-start', 10, 600],
        'run' => static fn(array $body, ?array $session): array => [
            'valg' => $requestOptions(
                $challengeNew('trin', $session['id'], null),
                $credentials($session['medlem']),
            ),
        ],
    ],
    'trin-slut' => [
        'method' => 'POST',
        'needs' => 'session',
        'limit' => ['trin-slut', 10, 600],
        'run' => static function (array $body, ?array $session) use (
            $answer,
            $assertion,
            $use,
        ): array {
            $checked = $assertion($answer($body), 'trin', $session);
            $use($checked, static function () use ($checked): void {
                stepup_mark();
                log_append('trin', $checked['medlem'], [
                    'passkey' => $checked['passkey'],
                    'enhed' => $checked['enhed'],
                ]);
            });
            return ['trin' => 0];
        },
    ],
    'ud' => [
        'method' => 'POST',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session): array {
            tx(static function () use ($session): void {
                log_append('ud', $session['medlem'], ['passkey' => $session['passkey']]);
                session_end();
            });
            header('Clear-Site-Data: "cache", "cookies", "storage"');
            return [];
        },
    ],
];
