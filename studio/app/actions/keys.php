<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/drafts.php';
require_once dirname(__DIR__) . '/team-keys.php';

$sizes = [
    'x' => 32,
    'k' => 1568,
    'sk' => 125,
    'hold' => 1661,
    'ed' => 32,
    'ml' => 2592,
    'aftryk' => 61,
];

$sealedBytes = static function (mixed $value, string $field, int $min, int $max): string {
    $bytes = body_bytes($value, $field, $min, $max);
    if ($bytes[0] !== "\x01") {
        invalid_field($field);
    }
    return $bytes;
};

$key = static function (array $body, string $field) use ($sizes, $sealedBytes): string {
    $value = $body[$field] ?? null;
    $size = $sizes[$field];
    return b64u(
        in_array($field, ['sk', 'hold', 'aftryk'], true)
            ? $sealedBytes($value, $field, $size, $size)
            : body_bytes($value, $field, $size, $size),
    );
};

$teamKeyNumber = static function (array $body): int {
    $nr = $body['hold_nr'] ?? null;
    if (!is_int($nr)) {
        invalid_field('hold_nr');
    }
    return $nr;
};

$boxesByPasskey = static function (mixed $list, string $self) use ($sizes, $sealedBytes): array {
    if (!is_array($list) || !array_is_list($list) || $list === [] || count($list) > 20) {
        invalid_field('pakker');
    }
    $boxes = [];
    foreach ($list as $item) {
        $passkey = is_array($item) ? $item['passkey'] ?? null : null;
        if (!is_row_id($passkey) || isset($boxes[$passkey]) || $passkey === $self) {
            invalid_field('pakker');
        }
        $box = $sealedBytes($item['hold'] ?? null, 'pakker', $sizes['hold'], $sizes['hold']);
        $boxes[$passkey] = b64u($box);
    }
    return $boxes;
};

$draftId = static function (array $body): string {
    $id = $body['id'] ?? null;
    if (!is_string($id) || preg_match('/^[0-9a-f]{32}$/D', $id) !== 1) {
        invalid_field('id');
    }
    return $id;
};

return [
    'noegler' => member_route('GET', null, static function (array $body, array $session): array {
        $self = $session['passkey'];
        $team = db_row('SELECT nr, ed, ml FROM hold ORDER BY nr DESC LIMIT 1');
        $nr = (int) ($team['nr'] ?? 0);
        return [
            'min' => device_keys($self),
            'hold_nr' => $nr,
            'signatur' =>
                $team === null
                    ? null
                    : [
                        'nr' => $nr,
                        'ed' => open_sealed('hold', 'ed', (string) $nr, $team['ed']),
                        'ml' => open_sealed('hold', 'ml', (string) $nr, $team['ml']),
                    ],
            'mangler' => devices_waiting($nr, $self),
        ];
    }),
    'noegler-gem' => stepup_route('POST', null, static function (array $body, array $session) use (
        $key,
    ): array {
        require_prf($session);
        $keys = ['x' => $key($body, 'x'), 'k' => $key($body, 'k'), 'sk' => $key($body, 'sk')];
        if (!device_keys_save($session, $keys)) {
            fail(409, 'optaget');
        }
        return [];
    }),
    'hold-opret' => stepup_route('POST', null, static function (array $body, array $session) use (
        $key,
    ): array {
        require_prf($session);
        $refused = team_create($session, [
            'hold' => $key($body, 'hold'),
            'ed' => $key($body, 'ed'),
            'ml' => $key($body, 'ml'),
        ]);
        if ($refused !== null) {
            fail($refused === 'laast' ? 403 : 409, $refused);
        }
        return ['hold_nr' => 1];
    }),
    'hold-pak' => stepup_route('POST', null, static function (array $body, array $session) use (
        $teamKeyNumber,
        $boxesByPasskey,
    ): array {
        $nr = require_team_key($session);
        if ($teamKeyNumber($body) !== $nr) {
            fail(409, 'rev');
        }
        $boxes = $boxesByPasskey($body['pakker'] ?? null, $session['passkey']);
        $refused = team_key_give($session, $nr, $boxes);
        if ($refused !== null) {
            fail($refused === 'mangler' ? 404 : 409, $refused);
        }
        return [];
    }),
    'hold-retur' => stepup_route('POST', null, static function (array $body, array $session) use (
        $teamKeyNumber,
    ): array {
        require_prf($session);
        $refused = team_key_return($session, $teamKeyNumber($body));
        if ($refused !== null) {
            fail(409, $refused);
        }
        return [];
    }),
    'aftryk-gem' => stepup_route('POST', null, static function (array $body, array $session) use (
        $key,
    ): array {
        require_team_key($session);
        $print = $key($body, 'aftryk');
        $self = $session['passkey'];
        $updated = tx(
            static fn(): int => db_run(
                'UPDATE e2e SET aftryk = ? WHERE passkey = ? AND aftryk IS NULL',
                [seal('e2e', 'aftryk', $self, $print), $self],
            )->rowCount(),
        );
        if ($updated !== 1) {
            fail(409, 'optaget');
        }
        return [];
    }),
    'kladder' => member_route('GET', null, static function (array $body, array $session): array {
        require_team_key($session);
        return ['kladder' => draft_list()];
    }),
    'kladde-gem' => member_route('POST', null, static function (array $body, array $session) use (
        $draftId,
        $sealedBytes,
    ): array {
        $nr = require_team_key($session);
        $id = $draftId($body);
        $rev = $body['rev'] ?? null;
        if (!is_int($rev) || $rev < 0) {
            invalid_field('rev');
        }
        $box = $sealedBytes($body['boks'] ?? null, 'boks', 31, 32768);
        if (ord($box[1]) !== $nr) {
            invalid_field('boks');
        }
        $owner = db_value('SELECT medlem FROM kladde WHERE id = ?', [$id]);
        if ($owner !== false && $owner !== $session['medlem']) {
            stepup_require();
        }
        $saved = draft_save($id, $rev, b64u($box), $session);
        if (is_string($saved)) {
            fail(['mangler' => 404, 'trin' => 403][$saved] ?? 409, $saved);
        }
        return ['rev' => $saved];
    }),
    'kladde-slet' => stepup_route('POST', null, static function (array $body, array $session) use (
        $draftId,
    ): array {
        require_team_key($session);
        $id = $draftId($body);
        tx(static fn() => db_run('DELETE FROM kladde WHERE id = ?', [$id]));
        return [];
    }),
];
