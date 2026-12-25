<?php
declare(strict_types=1);

return [
    'puls' => open_route('GET', null, static function (array $body): array {
        $modules =
            extension_loaded('sodium') &&
            extension_loaded('pdo_sqlite') &&
            extension_loaded('openssl');
        return ['pq' => $modules && pq_healthy(), 'moduler' => $modules];
    }),
];
