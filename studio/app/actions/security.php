<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/security-checks.php';
require_once dirname(__DIR__) . '/log-view.php';

return [
    'sikkerhed' => member_route('GET', ['sikkerhed', 600, 600], static function (
        array $body,
        array $session,
    ): array {
        return ['tjek' => security_checks($session), 'tid' => now()];
    }),
    'logbog' => member_route('GET', ['logbog', 600, 600], static function (
        array $body,
        array $session,
    ): array {
        $before = param('foer') === null ? null : param_int('foer', 0, 1, 999999999);
        $count = param_int('antal', 30, 1, 100);
        $kinds = log_view_kinds(param('art'));
        return [
            'linjer' => log_view_page($before, $count, $kinds),
            'hel' => log_verify()['hel'],
        ];
    }),
];
