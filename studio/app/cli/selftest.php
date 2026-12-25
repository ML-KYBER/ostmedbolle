<?php
declare(strict_types=1);

$private = static function (string $dir): bool {
    if ((fileperms($dir) & 0077) !== 0) {
        return false;
    }
    $items = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST,
    );
    foreach ($items as $item) {
        if (!$item->isLink() && ($item->getPerms() & 0077) !== 0) {
            return false;
        }
    }
    return true;
};

return [
    'selvtest' => [
        'help' => 'Tjekker moduler, datamappe, nøgler, database, logbog og Node',
        'run' => static function (array $args) use ($private): int {
            $checks = [
                'moduler' => static fn(): bool => extension_loaded('sodium') &&
                    extension_loaded('pdo_sqlite') &&
                    extension_loaded('openssl'),
                'datamappe' => static fn(): bool => (fileperms(data_dir_ready()) & 0777) === 0700 &&
                    $private(data_dir_ready()),
                'nøgler' => static fn(): bool => key_version() >= 1 &&
                    (fileperms(keys_dir()) & 0777) === 0700,
                'database' => static fn(): bool => db()
                    ->query('PRAGMA integrity_check')
                    ->fetchColumn() === 'ok' &&
                    db()->query('PRAGMA journal_mode')->fetchColumn() === 'wal' &&
                    db()->query('PRAGMA foreign_key_check')->fetchAll() === [],
                'forsegling' => static fn(): bool => open_sealed(
                    'selvtest',
                    'v',
                    '1',
                    seal('selvtest', 'v', '1', ['bolle' => 1.5]),
                ) === ['bolle' => 1.5],
                'logbog' => static fn(): bool => log_verify()['hel'],
                'node' => static function (): bool {
                    $reply = pq_call(['op' => 'selvtest']);
                    return $reply['ok'] === true &&
                        ($reply['mlkem'] ?? null) === true &&
                        ($reply['mldsa'] ?? null) === true;
                },
            ];
            $failed = 0;
            foreach ($checks as $name => $check) {
                try {
                    $passed = $check() === true;
                } catch (Throwable) {
                    $passed = false;
                }
                echo ($passed ? 'ok    ' : 'fejl  ') . $name . "\n";
                $failed += $passed ? 0 : 1;
            }
            return $failed === 0 ? 0 : 1;
        },
    ],
];
