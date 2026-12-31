<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/drafts.php';
require_once dirname(__DIR__) . '/team-keys.php';
require_once dirname(__DIR__) . '/team-rotation.php';

$sizes = [
    'x' => 32,
    'k' => 1568,
    'sk' => 125,
    'hold' => 1661,
    'ed' => 32,
    'ml' => 2592,
    'aftryk' => 61,
    'forrige' => 61,
    'sig' => 64,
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
        in_array($field, ['sk', 'hold', 'aftryk', 'forrige'], true)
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

$countOf = static function (array $body, string $field): int {
    $count = $body[$field] ?? null;
    if (!is_int($count) || $count < 0) {
        invalid_field($field);
    }
    return $count;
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
        $team = team_keys();
        $nr = $team['nr'] ?? 0;
        $mine = device_keys($self);
        return [
            'min' => $mine,
            'hold_nr' => $nr,
            'signatur' =>
                $team === null
                    ? null
                    : ['nr' => $nr, 'ed' => b64u($team['ed']), 'ml' => b64u($team['ml'])],
            'mistet' => team_key_is_lost(),
            'mangler' => devices_waiting($nr, $self),
            'skift' => team_key_is_exposed(),
            'forrige' => ($mine['hold_nr'] ?? null) === $nr ? team_key_before($nr) : null,
        ];
    }),
    'noegler-gem' => stepup_route(['laas-op'], null, static function (
        array $body,
        array $session,
    ) use ($key): array {
        $keys = ['x' => $key($body, 'x'), 'k' => $key($body, 'k'), 'sk' => $key($body, 'sk')];
        if (!device_keys_save($session, $keys)) {
            fail(409, 'optaget');
        }
        return [];
    }),
    'hold-opret' => stepup_route(['laas-op'], null, static function (
        array $body,
        array $session,
    ) use ($key): array {
        $made = team_create($session, [
            'hold' => $key($body, 'hold'),
            'ed' => $key($body, 'ed'),
            'ml' => $key($body, 'ml'),
        ]);
        if (is_string($made)) {
            fail($made === 'laast' ? 403 : 409, $made);
        }
        return ['hold_nr' => $made];
    }),
    'hold-pak' => stepup_route(['adgang'], null, static function (array $body, array $session) use (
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
    'hold-skift' => stepup_route(['skift'], null, static function (
        array $body,
        array $session,
    ) use ($teamKeyNumber, $key): array {
        $current = require_team_key($session);
        $nr = $teamKeyNumber($body);
        if ($nr !== $current + 1) {
            fail(409, 'rev');
        }
        if ($nr > TEAM_KEYS_MAX) {
            invalid_field('hold_nr');
        }
        $keys = [
            'hold' => $key($body, 'hold'),
            'ed' => $key($body, 'ed'),
            'ml' => $key($body, 'ml'),
            'aftryk' => $key($body, 'aftryk'),
            'forrige' => $key($body, 'forrige'),
        ];
        $message = 'bmo-studio/v1/holdskifte|' . $nr . '|' . $keys['ed'] . '|' . $keys['ml'];
        require_team_signature($current, $message, b64u_decode($key($body, 'sig')));
        $refused = team_rotate($session, $nr, $keys);
        if ($refused !== null) {
            fail(409, $refused);
        }
        return ['hold_nr' => $nr];
    }),
    'bokse' => member_route('GET', ['bokse', 60, 600], static function (
        array $body,
        array $session,
    ): array {
        return ['bokse' => boxes_left(require_team_key($session))];
    }),
    'bokse-gem' => member_route('POST', ['bokse-gem', 600, 600], static function (
        array $body,
        array $session,
    ) use ($key): array {
        $nr = require_team_key($session);
        if (team_key_before($nr) === null) {
            fail(409, 'rev');
        }
        $items = boxes_read($body['bokse'] ?? null, $nr);
        $signature = b64u_decode($key($body, 'sig'));
        require_team_signature($nr, boxes_message($nr, $items), $signature);
        return ['antal' => boxes_replace($items)];
    }),
    'skift-slut' => member_route('POST', ['skift-slut', 60, 600], static function (
        array $body,
        array $session,
    ) use ($countOf, $key): array {
        $nr = require_team_key($session);
        $lost = $countOf($body, 'tabt');
        $hours = $countOf($body, 'timer');
        $message = 'bmo-studio/v1/skift-slut|' . $nr . '|' . $lost . '|' . $hours;
        require_team_signature($nr, $message, b64u_decode($key($body, 'sig')));
        $refused = team_rotation_end($nr, $lost, $hours, $session['medlem']);
        if ($refused !== null) {
            fail(409, $refused);
        }
        return [];
    }),
    'hold-retur' => stepup_route(['laas-op'], null, static function (
        array $body,
        array $session,
    ) use ($teamKeyNumber): array {
        $refused = team_key_return($session, $teamKeyNumber($body));
        if ($refused !== null) {
            fail(409, $refused);
        }
        return [];
    }),
    'aftryk-gem' => stepup_route(['laas-op'], null, static function (
        array $body,
        array $session,
    ) use ($key): array {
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
        $countOf,
        $draftId,
        $key,
        $sealedBytes,
    ): array {
        $nr = require_team_key($session);
        $id = $draftId($body);
        $rev = $countOf($body, 'rev');
        $box = $sealedBytes($body['boks'] ?? null, 'boks', 31, 32768);
        require_box_key($box, $nr);
        $message = implode('|', ['bmo-studio/v1/kladde', $nr, $id, $rev, b64u($box)]);
        require_team_signature($nr, $message, b64u_decode($key($body, 'sig')));
        $saved = draft_save($id, $rev, $box, $session);
        if ($saved === 'trin') {
            fail(403, 'trin', ['handling' => STEPUP_CONTENT[0]]);
        }
        if (is_string($saved)) {
            fail(['laast' => 403, 'mangler' => 404][$saved] ?? 409, $saved);
        }
        return ['rev' => $saved];
    }),
    'kladde-slet' => stepup_route(STEPUP_CONTENT, null, static function (
        array $body,
        array $session,
    ) use ($draftId): array {
        require_team_key($session);
        $id = $draftId($body);
        tx(static fn() => draft_delete($id, $session['medlem']));
        return [];
    }),
];
