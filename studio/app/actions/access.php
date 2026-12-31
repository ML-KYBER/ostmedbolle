<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/passkeys.php';

$answer = static function (array $body): array {
    $value = $body['svar'] ?? null;
    if (!is_array($value) || $value === [] || array_is_list($value)) {
        fail(400, 'format');
    }
    $extensions = $value['clientExtensionResults'] ?? [];
    $hasSecret =
        is_array($extensions['prf'] ?? null) && array_key_exists('results', $extensions['prf']);
    if (!is_array($extensions) || $hasSecret) {
        fail(400, 'format');
    }
    return $value;
};

$invited = static fn(array $body): array => invitation_open($body['kode'] ?? null) ??
    fail_logged(404, 'mangler', 'invit');

$me = static function (): array {
    $session = session_current();
    if ($session === null) {
        return ['inde' => false];
    }
    $name = db_value('SELECT navn FROM medlem WHERE id = ?', [$session['medlem']]);
    return [
        'inde' => true,
        'medlem' => [
            'id' => $session['medlem'],
            'navn' => open_sealed('medlem', 'navn', $session['medlem'], $name),
        ],
        'passkey' => ['id' => $session['passkey']],
        'trin' => max(0, now() - $session['trin']),
        'handling' => $session['handling'],
        'udloeber' => $session['udloeber'],
    ];
};

$logPasskey = static function (string $kind, array $passkey, array $more = []): void {
    log_append(
        $kind,
        $passkey['member'],
        ['passkey' => $passkey['id'], 'enhed' => $passkey['device']] + $more,
    );
};

$confirms = static function (array $body): string {
    $kind = $body['handling'] ?? null;
    return in_array($kind, STEPUP_KINDS, true) ? $kind : invalid_field('handling');
};

return [
    'mig' => open_route('GET', null, static fn(array $body): array => $me()),
    'invit-se' => open_route('POST', ['invit-se', 10, 3600], static function (array $body) use (
        $invited,
    ): array {
        $invitation = $invited($body);
        return [
            'navn' => open_sealed('invitation', 'navn', $invitation['id'], $invitation['navn']),
        ];
    }),
    'opret-start' => open_route('POST', ['opret-start', 10, 3600], static function (
        array $body,
    ) use ($invited): array {
        $invitation = $invited($body);
        $person = invited_member($invitation);
        $challenge = challenge_new('opret', null, $invitation['id']);
        return ['valg' => passkey_creation($challenge, $person)];
    }),
    'opret-slut' => open_route('POST', ['opret-slut', 10, 3600], static function (array $body) use (
        $answer,
        $invited,
        $me,
    ): array {
        $response = $answer($body);
        $prf = $body['prf'] ?? null;
        if (!is_bool($prf)) {
            fail(400, 'format');
        }
        $invitation = $invited($body);
        $challenge =
            challenge_take($response, 'opret', null, $invitation['id']) ??
            fail_logged(422, 'ugyldig', 'udfordring', $invitation['medlem']);
        $member = $invitation['medlem'] ?? fail_logged(422, 'ugyldig', 'udfordring');
        try {
            $result = webauthn_verify_registration(
                $response,
                $challenge,
                config('origin'),
                config('rp_id'),
            );
        } catch (WebAuthnError $error) {
            fail_logged(422, 'ugyldig', $error->getMessage(), $member);
        }
        if (!in_array($result['alg'], PASSKEY_ALGORITHMS, true)) {
            fail_logged(422, 'ugyldig', 'alg', $member);
        }
        $refused = passkey_register($invitation['id'], $member, $result, $prf);
        if ($refused === 'id') {
            fail_logged(422, 'ugyldig', 'id', $member);
        }
        if ($refused === 'invit') {
            fail_logged(404, 'mangler', 'invit', $member);
        }
        return $me();
    }),
    'ind-start' => open_route(
        'POST',
        ['ind-start', 10, 600],
        static fn(array $body): array => [
            'valg' => passkey_request(challenge_new('ind', null, null), []),
        ],
    ),
    'ind-slut' => open_route('POST', ['ind-slut', 10, 600], static function (array $body) use (
        $answer,
        $logPasskey,
        $me,
    ): array {
        $passkey = passkey_check($answer($body), 'ind', null);
        passkey_use($passkey, static function () use ($passkey, $logPasskey): void {
            $logPasskey('ind', $passkey);
            session_begin($passkey['member'], $passkey['id']);
        });
        return $me();
    }),
    'trin-start' => member_route(
        'POST',
        ['trin-start', 30, 600],
        static fn(array $body, array $session): array => [
            'valg' => passkey_request(
                challenge_new('trin:' . $confirms($body), $session['id'], null),
                passkey_descriptors($session['medlem']),
            ),
        ],
    ),
    'trin-slut' => member_route('POST', ['trin-slut', 30, 600], static function (
        array $body,
        array $session,
    ) use ($answer, $confirms, $logPasskey): array {
        $kind = $confirms($body);
        $passkey = passkey_check($answer($body), 'trin:' . $kind, $session);
        passkey_use($passkey, static function () use ($kind, $passkey, $logPasskey): void {
            stepup_mark($kind);
            $logPasskey('trin', $passkey, ['handling' => $kind]);
        });
        return ['trin' => 0, 'handling' => $kind];
    }),
    'ud' => member_route('POST', null, static function (array $body, array $session): array {
        tx(static function () use ($session): void {
            log_append('ud', $session['medlem'], ['passkey' => $session['passkey']]);
            session_end();
        });
        header('Clear-Site-Data: "cache", "cookies", "storage"');
        return [];
    }),
];
