<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/stats.php';

return [
    'nyhedsbrev' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => ['nyhedsbrev', 120, 600],
        'run' => static function (array $body, ?array $session): array {
            $db = stats_open_store('nyhed.sqlite');
            if ($db === null) {
                return ['tilmeldte' => []];
            }
            $columns = $db->query('PRAGMA table_info(tilmeldt)')->fetchAll(PDO::FETCH_COLUMN, 1);
            if (!in_array('email', $columns, true)) {
                return ['tilmeldte' => []];
            }
            $name = in_array('navn', $columns, true) ? 'navn' : 'NULL';
            $rows = $db
                ->query("SELECT tid, $name AS navn, email FROM tilmeldt ORDER BY tid DESC, noegle")
                ->fetchAll(PDO::FETCH_ASSOC);
            return [
                'tilmeldte' => array_map(
                    static fn(array $row): array => [
                        'tid' => (int) $row['tid'],
                        'navn' =>
                            $row['navn'] === null || $row['navn'] === ''
                                ? null
                                : (string) $row['navn'],
                        'email' => (string) $row['email'],
                    ],
                    $rows,
                ),
            ];
        },
    ],
];
