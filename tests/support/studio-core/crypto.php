<?php
declare(strict_types=1);

return [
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
        $moved = db_value('SELECT navn FROM sted WHERE id = ?', [$second]);
        $version = static function (string $byte) use ($blob, $id): bool {
            $changed = $blob;
            $changed[1] = $byte;
            return throws(static fn() => open_sealed('sted', 'navn', $id, $changed));
        };
        return [
            'aaben' => open_sealed('sted', 'navn', $id, $blob),
            'laengde' => strlen($blob),
            'overlevede' => $survivors,
            'raekke' => throws(static fn() => open_sealed('sted', 'navn', $second, $moved)),
            'kolonne' => throws(static fn() => open_sealed('sted', 'by', $id, $blob)),
            'tabel' => throws(static fn() => open_sealed('besoeg', 'navn', $id, $blob)),
            'version' => $version("\x00") && $version("\x02") && $version("\xff"),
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
    'gammel-segl' => static function (array $in): array {
        $id = 'a1b2c3d4e5f60718';
        $version = (int) $in['nv'];
        $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
        $key = sodium_crypto_kdf_derive_from_key(
            32,
            1,
            'bmostudi',
            sodium_hex2bin(trim($in['noegle'])),
        );
        $aad = 'bmo-studio/v1/felt|sted|navn|' . $id . '|' . $version;
        $forged =
            "\x01" .
            pack('C', $version) .
            $nonce .
            sodium_crypto_aead_xchacha20poly1305_ietf_encrypt('"Forfalsket"', $aad, $nonce, $key);
        return [
            'afvist' => throws(static fn() => open_sealed('sted', 'navn', $id, $forged)),
            'nu' => open_sealed('sted', 'navn', $id, seal('sted', 'navn', $id, 'Ægte')) === 'Ægte',
            'version' => key_version(),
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
];
