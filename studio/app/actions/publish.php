<?php
declare(strict_types=1);

return [
    'udgiv-start' => member_route('POST', null, static function (
        array $body,
        array $session,
    ): array {
        require_team_key($session);
        return publish_start();
    }),
    'udgiv-slut' => stepup_route(['udgiv'], ['udgiv', 30, 600], static function (
        array $body,
        array $session,
    ): array {
        require_team_key($session);
        return publish_finish($body, $session['medlem']);
    }),
    'udgivet' => member_route(
        'GET',
        null,
        static fn(): array => [
            'fil' => publish_read(),
        ],
    ),
];
