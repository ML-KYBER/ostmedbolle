<?php
declare(strict_types=1);

return [
    'udgiv-start' => [
        'method' => 'POST',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session): array {
            publish_key_holder($session);
            return publish_start($session['medlem']);
        },
    ],
    'udgiv-slut' => [
        'method' => 'POST',
        'needs' => 'stepup',
        'limit' => ['udgiv', 30, 600],
        'run' => static function (array $body, ?array $session): array {
            publish_key_holder($session);
            return publish_finish($body, $session['medlem']);
        },
    ],
    'udgivet' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => null,
        'run' => static function (array $body, ?array $session): array {
            return ['fil' => publish_read()];
        },
    ],
];
