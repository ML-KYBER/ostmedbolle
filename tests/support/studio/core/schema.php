<?php
declare(strict_types=1);

/** What each version added, by the version before it. */
const SCHEMA_ADDED = [
    1 => ['logbog' => ['aaben'], 'e2e' => ['aftryk'], 'udgivelse' => ['log']],
    3 => ['session' => ['handling'], 'hold' => ['skift', 'forrige']],
];

return [
    'skema-ned' => static function (array $in): array {
        tx(static function (): void {
            for ($i = 1; $i <= 3; $i++) {
                log_append('ret', null, ['nr' => $i]);
            }
        });
        $links = db_rows('SELECT nr, aaben FROM logbog');
        foreach (SCHEMA_ADDED as $before => $tables) {
            foreach ($before >= $in['til'] ? $tables : [] as $table => $columns) {
                foreach ($columns as $column) {
                    db()->exec('ALTER TABLE ' . $table . ' DROP COLUMN ' . $column);
                }
            }
        }
        tx(static fn() => meta_write('schema', $in['til']));
        return ['links' => $links];
    },
    'skema-op' => static function (array $in): array {
        $missing = [];
        foreach (array_merge_recursive(...SCHEMA_ADDED) as $table => $columns) {
            $there = array_column(db_rows('PRAGMA table_info(' . $table . ')'), 'name');
            array_push($missing, ...array_diff($columns, $there));
        }
        return [
            'skema' => meta_read('schema'),
            'mangler' => $missing,
            'links' => db_rows('SELECT nr, aaben FROM logbog'),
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
