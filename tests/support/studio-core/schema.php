<?php
declare(strict_types=1);

return [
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
        tx(static fn() => meta_write('schema', 1));
        return ['ok' => true];
    },
    'skema-op' => static function (array $in): array {
        $columns = static fn(string $table): array => array_column(
            db_rows('PRAGMA table_info(' . $table . ')'),
            'name',
        );
        return [
            'skema' => meta_read('schema'),
            'kolonner' =>
                in_array('aaben', $columns('logbog'), true) &&
                in_array('aftryk', $columns('e2e'), true) &&
                in_array('log', $columns('udgivelse'), true),
            'aabne' => db_int('SELECT COUNT(*) FROM logbog WHERE aaben IS NOT NULL'),
            'hel' => log_verify()['hel'],
            'ny' => tx(static fn() => log_append('ret', null, ['nr' => 4])),
            'stadig' => log_verify()['hel'],
        ];
    },
    'sql' => static fn(array $in): array => [
        'raekker' => plain_rows(db_rows($in['sql'], $in['params'] ?? [])),
    ],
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
        $line = db_value('SELECT tekst FROM logbog WHERE nr = ?', [$nr]);
        $name = db_value('SELECT navn FROM sted WHERE id = ?', [$place]);
        return [
            'nr' => $nr,
            'linje' => ord($line[1]),
            'sted' => ord($name[1]),
            'aaben' => open_sealed('sted', 'navn', $place, $name),
        ];
    },
];
