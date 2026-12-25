<?php
declare(strict_types=1);

return [
    'cookie' => static fn(array $in): array => [
        'linje' => session_cookie('vaerdi', 43200),
        'slet' => session_cookie('', 0),
    ],
    'session-begin' => static function (array $in): array {
        [$member, $passkey] = make_member('Test B');
        $name = config('cookie');
        session_begin($member, $passkey);
        $first = $_COOKIE[$name];
        $current = session_current();
        session_begin($member, $passkey);
        $second = $_COOKIE[$name];
        $rows = db_int('SELECT COUNT(*) FROM session WHERE medlem = ?', [$member]);
        $_COOKIE[$name] = $first;
        $old = session_current();
        return [
            'ny' => $first !== $second,
            'raekker' => $rows,
            'foerste' => $current['medlem'] ?? null,
            'medlem' => $member,
            'gammel' => $old,
        ];
    },
];
