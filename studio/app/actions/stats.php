<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/stats-archive.php';
require_once dirname(__DIR__) . '/stats-days.php';
require_once dirname(__DIR__) . '/team-keys.php';
require_once dirname(__DIR__) . '/team-rotation.php';

$signature = static fn(array $body): string => body_bytes(
    $body['sig'] ?? null,
    'sig',
    SODIUM_CRYPTO_SIGN_BYTES,
    SODIUM_CRYPTO_SIGN_BYTES,
);

return [
    'statistik' => member_route('GET', ['statistik', 300, 600], static function (
        array $body,
        array $session,
    ): array {
        require_team_key($session);
        $days = param_int('dage', 70, 0, 800, 4);
        $scope = param('timer') ?? 'alle';
        $since = param_int('fra', 0, 0, 9999999999, 10);
        if ($scope !== 'alle' && $scope !== 'i-dag') {
            invalid_field('timer');
        }
        $now = now();
        $from =
            $days === 0
                ? stats_oldest_day($now)
                : date('Y-m-d', (int) strtotime('-' . $days . ' days', $now));
        $out = [
            'tid' => $now,
            'klar' => false,
            'noegle' => null,
            'nu' => ['t' => stats_hour($now), 'taeller' => (object) []],
            'minutter' => [],
            'timer' => [],
            'flere' => false,
            'dage' => [],
            'handlinger' => (object) stats_actions($from),
            'udgivelser' => stats_publishes((int) strtotime($from)),
        ];
        $conn = stats_db();
        $pk = stats_seal_closed($conn, $now);
        if ($conn === null || $pk === null) {
            return $out;
        }
        [$out['nu'], $out['minutter']] = stats_current($conn, $now);
        $hours = stats_hours($conn, $scope === 'i-dag' ? (int) strtotime('today', $now) : $since);
        $out['klar'] = true;
        $out['noegle'] = b64u($pk);
        $out['timer'] = array_slice($hours, 0, STATS_HOURS_PER_LOAD);
        $out['flere'] = count($hours) > STATS_HOURS_PER_LOAD;
        $out['dage'] = stats_days($conn, $from);
        return $out;
    }),
    'statistik-gem' => member_route('POST', ['statistik-gem', 120, 600], static function (
        array $body,
        array $session,
    ) use ($signature): array {
        $nr = require_team_key($session);
        $ids = stats_read_ids($body['timer'] ?? null, 'timer');
        $sig = $signature($body);
        $now = now();
        $days = stats_read_days($body['dage'] ?? null, $nr, $now);
        $signed = array_map(
            static fn(string $day, array $item): string => $day .
                '.' .
                $item['rev'] .
                '.' .
                b64u($item['box']),
            array_keys($days),
            $days,
        );
        $message = 'bmo-stat/v1/gem|' . implode(',', $signed) . '|' . implode(',', $ids);
        require_team_signature($nr, $message, $sig);
        $conn = stats_db();
        if ($conn === null || stats_key($conn) === null) {
            fail(409, 'ingen-noegle');
        }
        $hours = array_values(array_unique($ids));
        $refused = stats_save($conn, $nr, $days, $hours, $now);
        if ($refused === 'ugyldig') {
            invalid_field('timer');
        }
        if ($refused !== null) {
            fail($refused === 'laast' ? 403 : 409, $refused);
        }
        return ['dage' => count($days), 'timer' => count($hours)];
    }),
    'statistik-noegle' => member_route('POST', ['statistik-noegle', 20, 600], static function (
        array $body,
        array $session,
    ) use ($signature): array {
        $nr = require_team_key($session);
        $pk = body_bytes(
            $body['pk'] ?? null,
            'pk',
            SODIUM_CRYPTO_SCALARMULT_BYTES,
            SODIUM_CRYPTO_SCALARMULT_BYTES,
        );
        $sig = $signature($body);
        $keep = array_values(array_unique(stats_read_ids($body['behold'] ?? [], 'behold')));
        try {
            sodium_crypto_scalarmult(random_bytes(SODIUM_CRYPTO_SCALARMULT_SCALARBYTES), $pk);
        } catch (SodiumException) {
            invalid_field('pk');
        }
        require_team_signature($nr, 'bmo-stat/v1/noegle|' . b64u($pk), $sig);
        $conn = stats_db(true);
        $current = stats_key($conn);
        if ($current !== null && hash_equals($current, $pk)) {
            return ['sat' => false];
        }
        // A new team key brings this one with it: one Face ID for both, and every hour is moved.
        $isReset = $current !== null && team_key_before($nr) === null;
        if ($isReset) {
            stepup_require(['statistik']);
        }
        $dropped = stats_key_set($conn, $pk, $isReset ? $keep : null, now());
        $detail = [
            'statistik' => $current === null ? 'sat' : 'skiftet',
            'aftryk' => substr(hash('sha256', $pk), 0, 16),
        ];
        if ($dropped > 0) {
            $detail['slettet'] = $dropped;
        }
        tx(static fn(): int => log_append('noegle', $session['medlem'], $detail));
        return ['sat' => true];
    }),
];
