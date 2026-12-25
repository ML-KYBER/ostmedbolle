<?php
declare(strict_types=1);

$draftCap = 100;

$sizes = [
    'x' => 32,
    'k' => 1568,
    'sk' => 125,
    'hold' => 1661,
    'ed' => 32,
    'ml' => 2592,
    'aftryk' => 61,
];

$bytes = static function (
    mixed $value,
    string $field,
    int $min,
    int $max,
    bool $versioned,
): string {
    if (
        !is_string($value) ||
        strlen($value) > intdiv($max * 4 + 2, 3) ||
        preg_match('/^[A-Za-z0-9_-]+$/D', $value) !== 1
    ) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    try {
        $raw = b64u_decode($value);
    } catch (Throwable) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    if (strlen($raw) < $min || strlen($raw) > $max || ($versioned && $raw[0] !== "\x01")) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    return $raw;
};

$exact = static function (array $body, string $field) use ($sizes, $bytes): string {
    return b64u(
        $bytes(
            $body[$field] ?? null,
            $field,
            $sizes[$field],
            $sizes[$field],
            in_array($field, ['sk', 'hold', 'aftryk'], true),
        ),
    );
};

$draftId = static function (array $body): string {
    $id = $body['id'] ?? null;
    if (!is_string($id) || preg_match('/^[0-9a-f]{32}$/D', $id) !== 1) {
        fail(422, 'ugyldig', ['felt' => 'id']);
    }
    return $id;
};

$team = static function (): ?array {
    $row = db_run('SELECT nr, ed, ml FROM hold ORDER BY nr DESC LIMIT 1')->fetch();
    return $row === false ? null : $row;
};

$withPrf = static function (array $session): void {
    if (
        (int) db_run('SELECT prf FROM passkey WHERE id = ?', [
            $session['passkey'],
        ])->fetchColumn() !== 1
    ) {
        fail(403, 'laast');
    }
};

$holdsKey = static function (array $session) use ($withPrf): int {
    $withPrf($session);
    $current = db_run('SELECT MAX(nr) FROM hold')->fetchColumn();
    $mine = db_run('SELECT hold_nr FROM e2e WHERE passkey = ? AND hold IS NOT NULL', [
        $session['passkey'],
    ])->fetchColumn();
    if ($current === null || $mine === false || (int) $mine !== (int) $current) {
        fail(403, 'laast');
    }
    return (int) $current;
};

$opened = static fn(string $column, string $passkey, ?string $blob): ?string => $blob === null
    ? null
    : open_sealed('e2e', $column, $passkey, $blob);

$waiting = static function (int $nr, string $self) use ($opened): array {
    if ($nr === 0) {
        return [];
    }
    $list = [];
    $rows = db_run(
        'SELECT e.passkey, e.x, e.k, p.enhed, m.id AS medlem, m.navn FROM e2e e JOIN passkey p ON p.id = e.passkey JOIN medlem m ON m.id = p.medlem WHERE m.fjernet IS NULL AND e.passkey <> ? AND (e.hold IS NULL OR e.hold_nr <> ?) ORDER BY e.oprettet, e.passkey',
        [$self, $nr],
    )->fetchAll();
    foreach ($rows as $row) {
        $list[] = [
            'passkey' => $row['passkey'],
            'navn' => open_sealed('medlem', 'navn', $row['medlem'], $row['navn']),
            'enhed' => open_sealed('passkey', 'enhed', $row['passkey'], $row['enhed']),
            'x' => $opened('x', $row['passkey'], $row['x']),
            'k' => $opened('k', $row['passkey'], $row['k']),
        ];
    }
    return $list;
};

return [
    'noegler' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use (
            $team,
            $opened,
            $waiting,
        ): array {
            $current = $team();
            $nr = $current === null ? 0 : (int) $current['nr'];
            $self = $session['passkey'];
            $mine = db_run('SELECT x, k, sk, hold, hold_nr, aftryk FROM e2e WHERE passkey = ?', [
                $self,
            ])->fetch();
            return [
                'min' =>
                    $mine === false
                        ? null
                        : [
                            'x' => $opened('x', $self, $mine['x']),
                            'k' => $opened('k', $self, $mine['k']),
                            'sk' => $opened('sk', $self, $mine['sk']),
                            'hold' => $opened('hold', $self, $mine['hold']),
                            'hold_nr' => $mine['hold_nr'] === null ? null : (int) $mine['hold_nr'],
                            'aftryk' => $opened('aftryk', $self, $mine['aftryk']),
                        ],
                'hold_nr' => $nr,
                'signatur' =>
                    $current === null
                        ? null
                        : [
                            'nr' => $nr,
                            'ed' => open_sealed('hold', 'ed', (string) $nr, $current['ed']),
                            'ml' => open_sealed('hold', 'ml', (string) $nr, $current['ml']),
                        ],
                'mangler' => $waiting($nr, $self),
            ];
        },
    ],
    'noegler-gem' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($withPrf, $exact): array {
            $withPrf($session);
            $values = [
                'x' => $exact($body, 'x'),
                'k' => $exact($body, 'k'),
                'sk' => $exact($body, 'sk'),
            ];
            $self = $session['passkey'];
            $time = now();
            $stored = tx(static function () use ($values, $self, $time, $session): bool {
                if (
                    db_run('SELECT 1 FROM e2e WHERE passkey = ?', [$self])->fetchColumn() !== false
                ) {
                    return false;
                }
                db_run('INSERT INTO e2e (passkey, x, k, sk, oprettet) VALUES (?, ?, ?, ?, ?)', [
                    $self,
                    seal('e2e', 'x', $self, $values['x']),
                    seal('e2e', 'k', $self, $values['k']),
                    seal('e2e', 'sk', $self, $values['sk']),
                    $time,
                ]);
                $print = substr(
                    hash('sha256', b64u_decode($values['x']) . b64u_decode($values['k'])),
                    0,
                    16,
                );
                log_append('noegle', $session['medlem'], ['passkey' => $self, 'aftryk' => $print]);
                return true;
            });
            if (!$stored) {
                fail(409, 'optaget');
            }
            return [];
        },
    ],
    'hold-opret' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($withPrf, $exact): array {
            $withPrf($session);
            $values = [
                'hold' => $exact($body, 'hold'),
                'ed' => $exact($body, 'ed'),
                'ml' => $exact($body, 'ml'),
            ];
            $self = $session['passkey'];
            $time = now();
            $outcome = tx(static function () use ($values, $self, $session, $time): string {
                if (db_run('SELECT 1 FROM hold')->fetchColumn() !== false) {
                    return 'optaget';
                }
                if (
                    db_run('SELECT 1 FROM e2e WHERE passkey = ?', [$self])->fetchColumn() === false
                ) {
                    return 'laast';
                }
                db_run('INSERT INTO hold (nr, ed, ml, medlem, oprettet) VALUES (1, ?, ?, ?, ?)', [
                    seal('hold', 'ed', '1', $values['ed']),
                    seal('hold', 'ml', '1', $values['ml']),
                    $session['medlem'],
                    $time,
                ]);
                db_run('UPDATE e2e SET hold = ?, hold_nr = 1 WHERE passkey = ?', [
                    seal('e2e', 'hold', $self, $values['hold']),
                    $self,
                ]);
                log_append('noegle', $session['medlem'], ['hold' => 1, 'passkey' => $self]);
                return 'ok';
            });
            if ($outcome === 'optaget') {
                fail(409, 'optaget');
            }
            if ($outcome === 'laast') {
                fail(403, 'laast');
            }
            return ['hold_nr' => 1];
        },
    ],
    'hold-pak' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use (
            $holdsKey,
            $bytes,
            $sizes,
        ): array {
            $nr = $holdsKey($session);
            $given = $body['hold_nr'] ?? null;
            if (!is_int($given)) {
                fail(422, 'ugyldig', ['felt' => 'hold_nr']);
            }
            if ($given !== $nr) {
                fail(409, 'rev');
            }
            $list = $body['pakker'] ?? null;
            if (!is_array($list) || !array_is_list($list) || $list === [] || count($list) > 20) {
                fail(422, 'ugyldig', ['felt' => 'pakker']);
            }
            $wraps = [];
            foreach ($list as $item) {
                $id = is_array($item) ? $item['passkey'] ?? null : null;
                if (
                    !is_string($id) ||
                    preg_match('/^[0-9a-f]{16}$/D', $id) !== 1 ||
                    isset($wraps[$id]) ||
                    $id === $session['passkey']
                ) {
                    fail(422, 'ugyldig', ['felt' => 'pakker']);
                }
                $wraps[$id] = b64u(
                    $bytes($item['hold'] ?? null, 'pakker', $sizes['hold'], $sizes['hold'], true),
                );
            }
            $outcome = tx(static function () use ($wraps, $nr, $session): string {
                $rows = [];
                foreach (array_keys($wraps) as $id) {
                    $row = db_run(
                        'SELECT e.hold, e.hold_nr, p.enhed, m.id AS medlem, m.navn FROM e2e e JOIN passkey p ON p.id = e.passkey JOIN medlem m ON m.id = p.medlem WHERE e.passkey = ? AND m.fjernet IS NULL',
                        [$id],
                    )->fetch();
                    if ($row === false) {
                        return 'mangler';
                    }
                    if ($row['hold'] !== null && (int) $row['hold_nr'] === $nr) {
                        return 'optaget';
                    }
                    $rows[$id] = $row;
                }
                foreach ($wraps as $id => $hold) {
                    db_run('UPDATE e2e SET hold = ?, hold_nr = ? WHERE passkey = ?', [
                        seal('e2e', 'hold', $id, $hold),
                        $nr,
                        $id,
                    ]);
                    log_append('noegle', $session['medlem'], [
                        'hold' => $nr,
                        'passkey' => $id,
                        'navn' => open_sealed(
                            'medlem',
                            'navn',
                            $rows[$id]['medlem'],
                            $rows[$id]['navn'],
                        ),
                        'enhed' => open_sealed('passkey', 'enhed', $id, $rows[$id]['enhed']),
                    ]);
                }
                return 'ok';
            });
            if ($outcome === 'mangler') {
                fail(404, 'mangler');
            }
            if ($outcome === 'optaget') {
                fail(409, 'optaget');
            }
            return [];
        },
    ],
    'hold-retur' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($withPrf): array {
            $withPrf($session);
            $given = $body['hold_nr'] ?? null;
            if (!is_int($given)) {
                fail(422, 'ugyldig', ['felt' => 'hold_nr']);
            }
            $self = $session['passkey'];
            $outcome = tx(static function () use ($given, $self, $session): string {
                $row = db_run(
                    'SELECT e.hold_nr, p.enhed, m.id AS medlem, m.navn FROM e2e e JOIN passkey p ON p.id = e.passkey JOIN medlem m ON m.id = p.medlem WHERE e.passkey = ? AND e.hold IS NOT NULL',
                    [$self],
                )->fetch();
                if ($row === false || (int) $row['hold_nr'] !== $given) {
                    return 'rev';
                }
                if (
                    db_run(
                        'SELECT 1 FROM e2e WHERE passkey <> ? AND hold IS NOT NULL AND hold_nr = ?',
                        [$self, $given],
                    )->fetchColumn() === false
                ) {
                    return 'optaget';
                }
                db_run('UPDATE e2e SET hold = NULL, hold_nr = NULL WHERE passkey = ?', [$self]);
                log_append('noegle', $session['medlem'], [
                    'hold' => $given,
                    'passkey' => $self,
                    'navn' => open_sealed('medlem', 'navn', $row['medlem'], $row['navn']),
                    'enhed' => open_sealed('passkey', 'enhed', $self, $row['enhed']),
                    'retur' => true,
                ]);
                return 'ok';
            });
            if ($outcome !== 'ok') {
                fail(409, $outcome);
            }
            return [];
        },
    ],
    'aftryk-gem' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($holdsKey, $exact): array {
            $holdsKey($session);
            $value = $exact($body, 'aftryk');
            $self = $session['passkey'];
            $stored = tx(
                static fn(): bool => db_run(
                    'UPDATE e2e SET aftryk = ? WHERE passkey = ? AND aftryk IS NULL',
                    [seal('e2e', 'aftryk', $self, $value), $self],
                )->rowCount() === 1,
            );
            if (!$stored) {
                fail(409, 'optaget');
            }
            return [];
        },
    ],
    'kladder' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($holdsKey): array {
            $holdsKey($session);
            $list = [];
            foreach (
                db_run(
                    'SELECT id, medlem, boks, rev, aendret FROM kladde ORDER BY aendret DESC, id',
                )->fetchAll()
                as $row
            ) {
                $list[] = [
                    'id' => $row['id'],
                    'rev' => (int) $row['rev'],
                    'aendret' => (int) $row['aendret'],
                    'medlem' => $row['medlem'],
                    'boks' => open_sealed('kladde', 'boks', $row['id'], $row['boks']),
                ];
            }
            return ['kladder' => $list];
        },
    ],
    'kladde-gem' => [
        'method' => 'POST',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use (
            $holdsKey,
            $draftId,
            $bytes,
            $draftCap,
        ): array {
            $nr = $holdsKey($session);
            $id = $draftId($body);
            $rev = $body['rev'] ?? null;
            if (!is_int($rev) || $rev < 0) {
                fail(422, 'ugyldig', ['felt' => 'rev']);
            }
            $raw = $bytes($body['boks'] ?? null, 'boks', 31, 32768, true);
            if (ord($raw[1]) !== $nr) {
                fail(422, 'ugyldig', ['felt' => 'boks']);
            }
            $box = b64u($raw);
            $owner = db_run('SELECT medlem FROM kladde WHERE id = ?', [$id])->fetchColumn();
            if ($owner !== false && $owner !== $session['medlem']) {
                stepup_require();
            }
            $time = now();
            $outcome = tx(static function () use (
                $id,
                $rev,
                $box,
                $session,
                $time,
                $draftCap,
            ): int|string {
                if (db_run('SELECT 1 FROM besoeg WHERE uid = ?', [$id])->fetchColumn() !== false) {
                    return 'optaget';
                }
                $current = db_run('SELECT rev FROM kladde WHERE id = ?', [$id])->fetchColumn();
                if ($rev === 0) {
                    if ($current !== false) {
                        return 'rev';
                    }
                    if (
                        (int) db_run('SELECT COUNT(*) FROM kladde WHERE medlem = ?', [
                            $session['medlem'],
                        ])->fetchColumn() >= $draftCap
                    ) {
                        return 'fuld';
                    }
                    db_run(
                        'INSERT INTO kladde (id, medlem, boks, rev, aendret) VALUES (?, ?, ?, 1, ?)',
                        [$id, $session['medlem'], seal('kladde', 'boks', $id, $box), $time],
                    );
                    return 1;
                }
                if ($current === false) {
                    return 'mangler';
                }
                if ((int) $current !== $rev) {
                    return 'rev';
                }
                if (
                    db_run('SELECT medlem FROM kladde WHERE id = ?', [$id])->fetchColumn() !==
                        $session['medlem'] &&
                    $session['trin'] < now() - STEPUP_MAX
                ) {
                    return 'trin';
                }
                db_run(
                    'UPDATE kladde SET boks = ?, rev = ?, aendret = ? WHERE id = ? AND rev = ?',
                    [seal('kladde', 'boks', $id, $box), $rev + 1, $time, $id, $rev],
                );
                return $rev + 1;
            });
            if (is_string($outcome)) {
                fail(['mangler' => 404, 'trin' => 403][$outcome] ?? 409, $outcome);
            }
            return ['rev' => $outcome];
        },
    ],
    'kladde-slet' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => null,
        'run' => static function (array $body, ?array $session) use ($holdsKey, $draftId): array {
            $holdsKey($session);
            $id = $draftId($body);
            tx(static fn() => db_run('DELETE FROM kladde WHERE id = ?', [$id]));
            return [];
        },
    ],
];
