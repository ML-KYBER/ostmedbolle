<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli' || getenv('STUDIO_TEST') !== '1' || (string) getenv('STUDIO_DATA') === '') {
    fwrite(STDERR, "Kun til test: kræver STUDIO_TEST=1 og STUDIO_DATA\n");
    exit(2);
}

$app = (string) getenv('STUDIO_APP') ?: dirname(__DIR__, 2) . '/studio/app';
require $app . '/start.php';

function throws(callable $fn): bool
{
    try {
        $fn();
    } catch (Throwable) {
        return true;
    }
    return false;
}

function make_member(string $name): array
{
    $member = random_id();
    $passkey = random_id();
    $handle = b64u(random_bytes(16));
    $credential = b64u(random_bytes(16));
    tx(static function () use ($member, $passkey, $handle, $credential, $name): void {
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
        db_run(
            'INSERT INTO passkey (id, medlem, kid_h, kid, pk, alg, enhed, oprettet) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $passkey,
                $member,
                lookup('kid', $credential),
                seal('passkey', 'kid', $passkey, $credential),
                seal('passkey', 'pk', $passkey, b64u(random_bytes(77))),
                -7,
                seal('passkey', 'enhed', $passkey, 'Testenhed'),
                now(),
            ],
        );
    });
    return [$member, $passkey];
}

function plain_rows(array $rows): array
{
    return array_map(
        static fn(array $row): array => array_map(
            static fn(mixed $value): mixed => is_string($value) && !preg_match('//u', $value)
                ? ['b64' => b64u($value)]
                : $value,
            $row,
        ),
        $rows,
    );
}

function tamper_log(callable $change): array
{
    $rows = db_run('SELECT * FROM logbog ORDER BY nr')->fetchAll();
    tx($change);
    $result = log_verify();
    tx(static function () use ($rows): void {
        db_run('DELETE FROM logbog');
        foreach ($rows as $row) {
            db_run(
                'INSERT INTO logbog (nr, tid, medlem, art, tekst, kaede, aaben) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [
                    $row['nr'],
                    $row['tid'],
                    $row['medlem'],
                    $row['art'],
                    $row['tekst'],
                    $row['kaede'],
                    $row['aaben'],
                ],
            );
        }
    });
    return $result;
}

function all_sealed(): array
{
    $values = [];
    foreach (SEALED_COLUMNS as $table => [$idColumn, $columns]) {
        foreach (db_run('SELECT * FROM "' . $table . '"')->fetchAll() as $row) {
            foreach ($columns as $column) {
                if ($row[$column] !== null) {
                    $values[$table . '.' . $column . '.' . $row[$idColumn]] = [
                        'v' => open_sealed(
                            $table,
                            $column,
                            (string) $row[$idColumn],
                            $row[$column],
                        ),
                        'nv' => ord($row[$column][1]),
                    ];
                }
            }
        }
    }
    return $values;
}

$ops = [
    'vektor' => static fn(array $in): array => [
        'felt' => bin2hex(subkey(1)),
        'opslag' => bin2hex(sodium_crypto_generichash('x', subkey(2), 32)),
    ],
    'segl' => static function (array $in): array {
        $results = [];
        foreach (json_decode($in['json'], true, 64, JSON_THROW_ON_ERROR) as $value) {
            $results[] = [
                'ens' =>
                    open_sealed(
                        'sted',
                        'navn',
                        '00112233aabbccdd',
                        seal('sted', 'navn', '00112233aabbccdd', $value),
                    ) === $value,
                'type' => get_debug_type($value),
            ];
        }
        return [
            'resultater' => $results,
            'binaer_afvist' => throws(static fn() => seal('sted', 'navn', 'a', "\xff\xfe")),
        ];
    },
    'segl-brud' => static function (array $in): array {
        $id = 'a1b2c3d4e5f60718';
        $blob = seal('sted', 'navn', $id, 'Testbageriet');
        $survivors = 0;
        for ($i = 0; $i < strlen($blob); $i++) {
            $changed = $blob;
            $changed[$i] = chr(ord($changed[$i]) ^ 0x01);
            $survivors += throws(static fn() => open_sealed('sted', 'navn', $id, $changed)) ? 0 : 1;
        }
        [$first, $second] = [random_id(), random_id()];
        tx(static function () use ($first, $second): void {
            foreach ([$first, $second] as $index => $row) {
                db_run(
                    'INSERT INTO sted (id, slug_h, slug, navn, oprettet, aendret) VALUES (?, ?, ?, ?, ?, ?)',
                    [
                        $row,
                        lookup('slug', 'test-' . $row),
                        seal('sted', 'slug', $row, 'test-' . $row),
                        seal('sted', 'navn', $row, 'Sted ' . $index),
                        now(),
                        now(),
                    ],
                );
            }
            db_run('UPDATE sted SET navn = (SELECT navn FROM sted WHERE id = ?) WHERE id = ?', [
                $first,
                $second,
            ]);
        });
        $moved = db_run('SELECT navn FROM sted WHERE id = ?', [$second])->fetchColumn();
        $version = static function (int $byte) use ($blob, $id): bool {
            $changed = $blob;
            $changed[1] = chr($byte);
            return throws(static fn() => open_sealed('sted', 'navn', $id, $changed));
        };
        return [
            'aaben' => open_sealed('sted', 'navn', $id, $blob),
            'laengde' => strlen($blob),
            'overlevede' => $survivors,
            'raekke' => throws(static fn() => open_sealed('sted', 'navn', $second, $moved)),
            'kolonne' => throws(static fn() => open_sealed('sted', 'by', $id, $blob)),
            'tabel' => throws(static fn() => open_sealed('besoeg', 'navn', $id, $blob)),
            'version' => $version(0) && $version(2) && $version(255),
            'kort' =>
                throws(static fn() => open_sealed('sted', 'navn', $id, substr($blob, 0, -1))) &&
                throws(static fn() => open_sealed('sted', 'navn', $id, '')),
            'null' => open_sealed('sted', 'navn', $id, null) === null,
        ];
    },
    'opslag' => static fn(array $in): array => [
        'kode' => lookup('kode', 'bolle'),
        'kid' => lookup('kid', 'bolle'),
        'ukendt_afvist' => throws(static fn() => lookup('andet', 'bolle')),
    ],
    'b64u' => static fn(array $in): array => [
        'rundtur' => b64u_decode(b64u("\x00\xff\x10bolle")) === "\x00\xff\x10bolle",
        'afvist' => array_map(
            static fn(string $bad): bool => throws(static fn() => b64u_decode($bad)),
            ['AB', 'A', 'AA==', 'A+B/', 'AA AA'],
        ),
    ],
    'logbog' => static function (array $in): array {
        [$member] = make_member('Test A');
        $outside = throws(static fn() => log_append('ret', null, []));
        $unknown = throws(static fn() => tx(static fn() => log_append('hemmelig', null, [])));
        tx(static function () use ($member): void {
            for ($i = 1; $i <= 50; $i++) {
                log_append($i % 2 === 0 ? 'ret' : 'ind', $i % 3 === 0 ? null : $member, [
                    'sted' => 'Testbageriet ' . $i,
                    'antal' => $i,
                ]);
            }
        });
        $last = db_run('SELECT kaede FROM logbog WHERE nr = 50')->fetchColumn();
        return [
            'uden_tx_afvist' => $outside,
            'ukendt_afvist' => $unknown,
            'hel' => log_verify(),
            'hoved' => log_head() === $last,
            'seneste' => array_map(
                static fn(array $line): array => [$line['nr'], $line['tekst']['antal'] ?? null],
                log_lines(null, 3),
            ),
            'foer' => count(log_lines(46, 100)),
            'tekst' => tamper_log(
                static fn() => db_run('UPDATE logbog SET tekst = ? WHERE nr = 25', [
                    seal('logbog', 'tekst', '25', json_encode(['sted' => 'Andet'])),
                ]),
            ),
            'felt' => tamper_log(
                static fn() => db_run('UPDATE logbog SET tid = tid + 1 WHERE nr = 30'),
            ),
            'art' => tamper_log(
                static fn() => db_run("UPDATE logbog SET art = 'slet' WHERE nr = 31"),
            ),
            'medlem' => tamper_log(
                static fn() => db_run('UPDATE logbog SET medlem = NULL WHERE nr = 32'),
            ),
            'fjernet' => tamper_log(static fn() => db_run('DELETE FROM logbog WHERE nr = 20')),
            'byttet' => tamper_log(static function (): void {
                db_run('UPDATE logbog SET nr = -1 WHERE nr = 10');
                db_run('UPDATE logbog SET nr = 10 WHERE nr = 11');
                db_run('UPDATE logbog SET nr = 11 WHERE nr = -1');
            }),
            'sidste' => tamper_log(static fn() => db_run('DELETE FROM logbog WHERE nr = 50')),
            'efter' => log_verify(),
        ];
    },
    'cookie' => static fn(array $in): array => [
        'linje' => session_cookie('vaerdi', 43200),
        'slet' => session_cookie('', 0),
    ],
    'session-begin' => static function (array $in): array {
        [$member, $passkey] = make_member('Test B');
        $name = config('cookie');
        session_begin($member, $passkey);
        $first = $_COOKIE[$name];
        $current = session_current();
        session_begin($member, $passkey);
        $second = $_COOKIE[$name];
        $rows = (int) db_run('SELECT COUNT(*) FROM session WHERE medlem = ?', [
            $member,
        ])->fetchColumn();
        $_COOKIE[$name] = $first;
        $old = session_current();
        return [
            'ny' => $first !== $second,
            'raekker' => $rows,
            'foerste' => $current['medlem'] ?? null,
            'medlem' => $member,
            'gammel' => $old,
        ];
    },
    'pq' => static function (array $in): array {
        $start = microtime(true);
        try {
            return ['svar' => pq_call($in['foresp']), 'sekunder' => microtime(true) - $start];
        } catch (PqError $error) {
            return ['fejl' => $error->getMessage(), 'sekunder' => microtime(true) - $start];
        }
    },
    'rotation-forbered' => static function (array $in): array {
        [$member, $passkey] = make_member('Test A');
        $place = random_id();
        $visit = random_id();
        $time = now();
        tx(static function () use ($member, $passkey, $place, $visit, $time): void {
            foreach (['brugt' => $time, 'ny' => null] as $kind => $used) {
                $id = random_id();
                db_run(
                    'INSERT INTO invitation (id, kode_h, navn, udloeber, brugt) VALUES (?, ?, ?, ?, ?)',
                    [
                        $id,
                        lookup('kode', $kind . $id),
                        seal('invitation', 'navn', $id, 'Test B'),
                        $time + 86400,
                        $used,
                    ],
                );
            }
            $challenge = random_id();
            db_run('INSERT INTO udfordring (id, h, art, udloeber) VALUES (?, ?, ?, ?)', [
                $challenge,
                lookup('udfordring', $challenge),
                'ind',
                $time + 300,
            ]);
            db_run(
                'INSERT INTO sted (id, slug_h, slug, navn, "by", lat, lon, bun, t, web, menu, lukket, oprettet, aendret) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    $place,
                    lookup('slug', 'testbageriet'),
                    seal('sted', 'slug', $place, 'testbageriet'),
                    seal('sted', 'navn', $place, 'Testbageriet'),
                    seal('sted', 'by', $place, 'Nørrebro'),
                    seal('sted', 'lat', $place, 55.6872),
                    seal('sted', 'lon', $place, 12.5537),
                    seal('sted', 'bun', $place, 3),
                    seal('sted', 't', $place, ['ma' => '7-17']),
                    seal('sted', 'web', $place, 'https://example.invalid/'),
                    seal('sted', 'menu', $place, null),
                    seal('sted', 'lukket', $place, false),
                    $time,
                    $time,
                ],
            );
            db_run(
                'INSERT INTO besoeg (id, sted, uid, dato, bolle, smor, ost, kaffe, sodt, ostetype, pris, pris_kit, link, note, oprettet, aendret) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    $visit,
                    $place,
                    bin2hex(random_bytes(16)),
                    seal('besoeg', 'dato', $visit, '2026-10-22'),
                    seal('besoeg', 'bolle', $visit, 4.5),
                    seal('besoeg', 'smor', $visit, 4),
                    seal('besoeg', 'ost', $visit, 3.5),
                    seal('besoeg', 'kaffe', $visit, 5),
                    seal('besoeg', 'sodt', $visit, 0),
                    seal('besoeg', 'ostetype', $visit, 'Havarti'),
                    seal('besoeg', 'pris', $visit, 42.5),
                    seal('besoeg', 'pris_kit', $visit, 65),
                    seal('besoeg', 'link', $visit, ''),
                    null,
                    $time,
                    $time,
                ],
            );
            $draft = bin2hex(random_bytes(16));
            db_run('INSERT INTO kladde (id, medlem, boks, aendret) VALUES (?, ?, ?, ?)', [
                $draft,
                $member,
                seal('kladde', 'boks', $draft, b64u(random_bytes(40))),
                $time,
            ]);
            db_run(
                'INSERT INTO e2e (passkey, x, k, sk, hold, hold_nr, oprettet) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [
                    $passkey,
                    seal('e2e', 'x', $passkey, b64u(random_bytes(32))),
                    seal('e2e', 'k', $passkey, b64u(random_bytes(1568))),
                    seal('e2e', 'sk', $passkey, b64u(random_bytes(125))),
                    seal('e2e', 'hold', $passkey, b64u(random_bytes(1661))),
                    1,
                    $time,
                ],
            );
            db_run('INSERT INTO hold (nr, ed, ml, medlem, oprettet) VALUES (?, ?, ?, ?, ?)', [
                1,
                seal('hold', 'ed', '1', b64u(random_bytes(32))),
                seal('hold', 'ml', '1', b64u(random_bytes(2592))),
                $member,
                $time,
            ]);
            $change = random_id();
            db_run(
                'INSERT INTO aendring (id, medlem, tid, tabel, raekke, foer) VALUES (?, ?, ?, ?, ?, ?)',
                [
                    $change,
                    $member,
                    $time,
                    'sted',
                    $place,
                    seal('aendring', 'foer', $change, ['navn' => 'Gammelt navn', 'rev' => 1]),
                ],
            );
            for ($i = 1; $i <= 5; $i++) {
                log_append('ret', $member, ['sted' => 'Testbageriet', 'nr' => $i]);
            }
        });
        session_create($member, $passkey);
        limit('test', 'cli', 10, 600);
        return ['vaerdier' => all_sealed()];
    },
    'rotation-tjek' => static function (array $in): array {
        $lookups = true;
        foreach (SEALED_LOOKUPS as [$table, $hashColumn, $source, $purpose]) {
            foreach (db_run('SELECT * FROM "' . $table . '"')->fetchAll() as $row) {
                $lookups =
                    $lookups &&
                    hash_equals(
                        lookup($purpose, open_sealed($table, $source, $row['id'], $row[$source])),
                        $row[$hashColumn],
                    );
            }
        }
        $count = static fn(string $sql): int => (int) db_run($sql)->fetchColumn();
        return [
            'vaerdier' => all_sealed(),
            'version' => key_version(),
            'opslag' => $lookups,
            'logbog' => log_verify(),
            'sidste' => log_lines(null, 1)[0],
            'session' => $count('SELECT COUNT(*) FROM session'),
            'udfordring' => $count('SELECT COUNT(*) FROM udfordring'),
            'invitation_ny' => $count('SELECT COUNT(*) FROM invitation WHERE brugt IS NULL'),
            'invitation_brugt' => $count('SELECT COUNT(*) FROM invitation WHERE brugt IS NOT NULL'),
            'forsoeg' => $count('SELECT COUNT(*) FROM forsoeg'),
        ];
    },
    'halten' => static function (array $in): array {
        db();
        lookup('kid', 'holdt');
        file_put_contents($in['klar'], '1');
        $deadline = microtime(true) + 20;
        while (!is_file($in['gaa']) && microtime(true) < $deadline) {
            usleep(20000);
        }
        $place = random_id();
        $nr = tx(static function () use ($place): int {
            db_run(
                'INSERT INTO sted (id, slug_h, slug, navn, oprettet, aendret) VALUES (?, ?, ?, ?, ?, ?)',
                [
                    $place,
                    lookup('slug', 'holdt-' . $place),
                    seal('sted', 'slug', $place, 'holdt-' . $place),
                    seal('sted', 'navn', $place, 'Holdt'),
                    now(),
                    now(),
                ],
            );
            return log_append('ret', null, ['sted' => 'Holdt']);
        });
        $line = db_run('SELECT tekst FROM logbog WHERE nr = ?', [$nr])->fetchColumn();
        $name = db_run('SELECT navn FROM sted WHERE id = ?', [$place])->fetchColumn();
        return [
            'nr' => $nr,
            'linje' => ord($line[1]),
            'sted' => ord($name[1]),
            'aaben' => open_sealed('sted', 'navn', $place, $name),
        ];
    },
    'gammel-segl' => static function (array $in): array {
        $id = 'a1b2c3d4e5f60718';
        $version = (int) $in['nv'];
        $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
        $key = sodium_crypto_kdf_derive_from_key(32, 1, 'bmostudi', hex2bin(trim($in['noegle'])));
        $aad = 'bmo-studio/v1/felt|sted|navn|' . $id . '|' . $version;
        $forged =
            "\x01" .
            chr($version) .
            $nonce .
            sodium_crypto_aead_xchacha20poly1305_ietf_encrypt('"Forfalsket"', $aad, $nonce, $key);
        return [
            'afvist' => throws(static fn() => open_sealed('sted', 'navn', $id, $forged)),
            'nu' => open_sealed('sted', 'navn', $id, seal('sted', 'navn', $id, 'Ægte')) === 'Ægte',
            'version' => key_version(),
        ];
    },
    'logbog-tom' => static function (array $in): array {
        $fresh = log_verify();
        tx(static function (): void {
            for ($i = 1; $i <= 5; $i++) {
                log_append('ret', null, ['nr' => $i]);
            }
        });
        $five = log_verify();
        tx(static function (): void {
            db_run('DELETE FROM logbog');
            db_run("DELETE FROM meta WHERE k = 'logbog'");
        });
        return ['ny' => $fresh, 'fem' => $five, 'tom' => log_verify()];
    },
    'afvist-loft' => static function (array $in): array {
        $numbers = [];
        for ($i = 0; $i < $in['antal']; $i++) {
            $numbers[] = tx(
                static fn() => log_append('afvist', null, ['grund' => 'test', 'i' => $i]),
            );
        }
        return [
            'linjer' => (int) db_run(
                "SELECT COUNT(*) FROM logbog WHERE art = 'afvist'",
            )->fetchColumn(),
            'tomme' => count(array_filter($numbers, static fn(int $nr): bool => $nr === 0)),
            'sidste' => log_lines(null, 1)[0]['tekst'] ?? null,
            'hel' => log_verify()['hel'],
        ];
    },
    'afvist-medlem' => static function (array $in): array {
        [$member] = make_member('Test A');
        $anonymous = [];
        for ($i = 0; $i < 62; $i++) {
            $anonymous[] = tx(
                static fn() => log_append('afvist', null, ['grund' => 'test', 'i' => $i]),
            );
        }
        $own = [];
        for ($i = 0; $i < 62; $i++) {
            $own[] = tx(static fn() => log_append('afvist', $member, ['grund' => 'signatur']));
        }
        $lines = log_lines(null, 2);
        return [
            'anonymeTomme' => count(
                array_filter($anonymous, static fn(int $nr): bool => $nr === 0),
            ),
            'foerste' => $own[0] > 0,
            'egneTomme' => count(array_filter($own, static fn(int $nr): bool => $nr === 0)),
            'loft' => $lines[0]['tekst']['grund'] ?? null,
            'loftMedlem' => $lines[0]['medlem'] === $member,
            'hel' => log_verify()['hel'],
        ];
    },
    'skema-1' => static function (array $in): array {
        tx(static function (): void {
            for ($i = 1; $i <= 3; $i++) {
                log_append('ret', null, ['nr' => $i]);
            }
        });
        foreach (
            [
                'ALTER TABLE logbog DROP COLUMN aaben',
                'ALTER TABLE e2e DROP COLUMN aftryk',
                'ALTER TABLE udgivelse DROP COLUMN log',
            ]
            as $statement
        ) {
            db()->exec($statement);
        }
        tx(
            static fn() => db_run("UPDATE meta SET v = ? WHERE k = 'schema'", [
                seal('meta', 'v', 'schema', 1),
            ]),
        );
        return ['ok' => true];
    },
    'skema-op' => static function (array $in): array {
        $columns = static fn(string $table): array => array_column(
            db_run('PRAGMA table_info(' . $table . ')')->fetchAll(),
            'name',
        );
        return [
            'skema' => open_sealed(
                'meta',
                'v',
                'schema',
                db_run("SELECT v FROM meta WHERE k = 'schema'")->fetchColumn(),
            ),
            'kolonner' =>
                in_array('aaben', $columns('logbog'), true) &&
                in_array('aftryk', $columns('e2e'), true) &&
                in_array('log', $columns('udgivelse'), true),
            'aabne' => (int) db_run(
                'SELECT COUNT(*) FROM logbog WHERE aaben IS NOT NULL',
            )->fetchColumn(),
            'hel' => log_verify()['hel'],
            'ny' => tx(static fn() => log_append('ret', null, ['nr' => 4])),
            'stadig' => log_verify()['hel'],
        ];
    },
    'sql' => static fn(array $in): array => [
        'raekker' => plain_rows(db_run($in['sql'], $in['params'] ?? [])->fetchAll()),
    ],
];

$input = json_decode((string) stream_get_contents(STDIN), true, 64, JSON_THROW_ON_ERROR);
echo json_encode(
    $ops[$input['op']]($input),
    JSON_THROW_ON_ERROR |
        JSON_UNESCAPED_SLASHES |
        JSON_UNESCAPED_UNICODE |
        JSON_PRESERVE_ZERO_FRACTION,
),
    "\n";
