<?php
declare(strict_types=1);

/** One row of every kind that a new key must seal again, and one of every kind it deletes. */
function fill_every_table(string $member, string $passkey): void
{
    $time = now();
    foreach (['brugt' => $time, 'ny' => null] as $kind => $used) {
        $id = random_id();
        insert_row('invitation', $id, [
            'kode_h' => lookup('kode', $kind . $id),
            'navn' => 'Test B',
            'udloeber' => $time + 86400,
            'brugt' => $used,
        ]);
    }
    $challenge = random_id();
    insert_row('udfordring', $challenge, [
        'h' => lookup('udfordring', $challenge),
        'art' => 'ind',
        'udloeber' => $time + 300,
    ]);
    $place = fill_place($time);
    insert_row('kladde', bin2hex(random_bytes(16)), [
        'medlem' => $member,
        'boks' => b64u(random_bytes(40)),
        'aendret' => $time,
    ]);
    insert_row('e2e', $passkey, [
        'x' => b64u(random_bytes(32)),
        'k' => b64u(random_bytes(1568)),
        'sk' => b64u(random_bytes(125)),
        'hold' => b64u(random_bytes(1661)),
        'hold_nr' => 1,
        'oprettet' => $time,
    ]);
    insert_row('hold', '1', [
        'ed' => b64u(random_bytes(32)),
        'ml' => b64u(random_bytes(2592)),
        'medlem' => $member,
        'oprettet' => $time,
    ]);
    insert_row('aendring', random_id(), [
        'medlem' => $member,
        'tid' => $time,
        'tabel' => 'sted',
        'raekke' => $place,
        'foer' => ['navn' => 'Gammelt navn', 'rev' => 1],
    ]);
    for ($i = 1; $i <= 5; $i++) {
        log_append('ret', $member, ['sted' => 'Testbageriet', 'nr' => $i]);
    }
}

/** @return string its id */
function fill_place(int $time): string
{
    $place = random_id();
    insert_row('sted', $place, [
        'slug_h' => lookup('slug', 'testbageriet'),
        'slug' => 'testbageriet',
        'navn' => 'Testbageriet',
        'by' => 'Nørrebro',
        'lat' => 55.6872,
        'lon' => 12.5537,
        'bun' => 3,
        't' => ['ma' => '7-17'],
        'web' => 'https://example.invalid/',
        'menu' => null,
        'lukket' => false,
        'oprettet' => $time,
        'aendret' => $time,
    ]);
    insert_row('besoeg', random_id(), [
        'sted' => $place,
        'uid' => bin2hex(random_bytes(16)),
        'dato' => '2026-10-22',
        'bolle' => 4.5,
        'smor' => 4,
        'ost' => 3.5,
        'kaffe' => 5,
        'sodt' => 0,
        'ostetype' => 'Havarti',
        'pris' => 42.5,
        'pris_kit' => 65,
        'link' => '',
        'oprettet' => $time,
        'aendret' => $time,
    ]);
    return $place;
}

return [
    'rotation-forbered' => static function (array $in): array {
        [$member, $passkey] = make_member('Test A');
        tx(static fn() => fill_every_table($member, $passkey));
        session_create($member, $passkey);
        limit('test', 'cli', 10, 600);
        return ['vaerdier' => all_sealed()];
    },
    'rotation-tjek' => static function (array $in): array {
        $lookups = true;
        foreach (SEALED_LOOKUPS as [$table, $hashColumn, $source, $purpose]) {
            foreach (db_rows('SELECT * FROM "' . $table . '"') as $row) {
                $lookups =
                    $lookups &&
                    hash_equals(
                        lookup($purpose, open_sealed($table, $source, $row['id'], $row[$source])),
                        $row[$hashColumn],
                    );
            }
        }
        return [
            'vaerdier' => all_sealed(),
            'version' => key_version(),
            'opslag' => $lookups,
            'logbog' => log_verify(),
            'sidste' => log_lines(null, 1)[0],
            'session' => db_int('SELECT COUNT(*) FROM session'),
            'udfordring' => db_int('SELECT COUNT(*) FROM udfordring'),
            'invitation_ny' => db_int('SELECT COUNT(*) FROM invitation WHERE brugt IS NULL'),
            'invitation_brugt' => db_int('SELECT COUNT(*) FROM invitation WHERE brugt IS NOT NULL'),
            'forsoeg' => db_int('SELECT COUNT(*) FROM forsoeg'),
        ];
    },
];
