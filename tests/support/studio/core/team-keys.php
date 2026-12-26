<?php
declare(strict_types=1);

return [
    'hold-pak' => static function (array $in): array {
        [$member, $passkey] = make_member('Test C', $in['passkey']);
        session_begin($member, $passkey);
        $session = session_require();
        $key = b64u(random_bytes(32));
        device_keys_save($session, ['x' => $key, 'k' => $key, 'sk' => $key]);
        $refused = team_key_give($session, 1, [$passkey => 'boks']);
        return ['fejl' => $refused, 'hold' => device_keys($passkey)['hold'] ?? null];
    },
];
