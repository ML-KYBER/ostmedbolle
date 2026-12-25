<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/security-checks.php';
require_once dirname(__DIR__) . '/log-view.php';

$whole = static function (string $name, int $fallback, int $min, int $max): int {
    $text = param($name);
    if ($text === null) {
        return $fallback;
    }
    if (preg_match('/^[0-9]{1,9}$/D', $text) !== 1 || (int) $text < $min || (int) $text > $max) {
        fail(422, 'ugyldig', ['felt' => $name]);
    }
    return (int) $text;
};

return [
    'sikkerhed' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => ['sikkerhed', 600, 600],
        'run' => static function (array $body, ?array $session): array {
            return ['tjek' => security_checks($session), 'tid' => now()];
        },
    ],
    'logbog' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => ['logbog', 600, 600],
        'run' => static function (array $body, ?array $session) use ($whole): array {
            $before = param('foer') === null ? null : $whole('foer', 0, 1, 999999999);
            $count = $whole('antal', 30, 1, 100);
            $kinds = log_view_kinds(param('art'));
            return [
                'linjer' => log_view_page($before, $count, $kinds),
                'hel' => log_verify()['hel'],
            ];
        },
    ],
];
