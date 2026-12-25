<?php
declare(strict_types=1);

return [
    'puls' => [
        'method' => 'GET',
        'needs' => null,
        'limit' => null,
        'run' => static function (array $body, ?array $session): array {
            $modules =
                extension_loaded('sodium') &&
                extension_loaded('pdo_sqlite') &&
                extension_loaded('openssl');
            return ['pq' => $modules && pq_healthy(), 'moduler' => $modules];
        },
    ],
];
