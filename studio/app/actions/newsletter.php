<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/stats-days.php';

return [
    'nyhedsbrev' => member_route('GET', ['nyhedsbrev', 120, 600], static function (): array {
        $conn = stats_open_store('nyhed.sqlite');
        if ($conn === null) {
            return ['tilmeldte' => []];
        }
        $columns = pdo_run($conn, 'PRAGMA table_info(tilmeldt)')->fetchAll(PDO::FETCH_COLUMN, 1);
        if (!in_array('email', $columns, true)) {
            return ['tilmeldte' => []];
        }
        $name = in_array('navn', $columns, true) ? 'navn' : 'NULL';
        $rows = pdo_run(
            $conn,
            "SELECT tid, $name AS navn, email FROM tilmeldt ORDER BY tid DESC, noegle",
        );
        return [
            'tilmeldte' => array_map(
                static fn(array $row): array => [
                    'tid' => (int) $row['tid'],
                    'navn' => (string) $row['navn'] === '' ? null : (string) $row['navn'],
                    'email' => (string) $row['email'],
                ],
                $rows->fetchAll(),
            ),
        ];
    }),
];
