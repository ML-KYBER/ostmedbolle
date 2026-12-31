<?php
declare(strict_types=1);

require_once app_dir() . '/drafts.php';
require_once app_dir() . '/members.php';
require_once app_dir() . '/publish.php';
require_once app_dir() . '/security-checks.php';
require_once app_dir() . '/stats-archive.php';
require_once app_dir() . '/team-rotation.php';

/** @return Session a new member, whose device has keys of its own */
function make_device(string $name): array
{
    [$member, $passkey] = make_member($name);
    session_begin($member, $passkey);
    $session = session_require();
    $key = b64u(random_bytes(32));
    device_keys_save($session, ['x' => $key, 'k' => $key, 'sk' => $key]);
    return $session;
}

$keys = ['hold' => 'boks', 'ed' => 'ed', 'ml' => 'ml'];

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
    'hold-sidste' => static function () use ($keys): array {
        $a = make_device('Test A');
        $b = make_device('Test B');
        $out = ['first' => team_create($a, $keys), 'second' => team_create($b, $keys)];
        team_key_give($a, 1, [$b['passkey'] => 'boks']);
        $out['twoHaveIt'] = team_key_would_be_lost('id', $a['passkey']);
        team_key_return($b, 1);
        $out['numberAfterReturn'] = device_keys($b['passkey'])['hold_nr'] ?? null;
        $out['lastDevice'] = team_key_would_be_lost('id', $a['passkey']);
        $out['lastMember'] = team_key_would_be_lost('medlem', $a['medlem']);
        $out['notTheLast'] = team_key_would_be_lost('id', $b['passkey']);
        $out['handedBackAndRemoved'] = passkey_remove($b['passkey'])['hadTeamKey'] ?? null;
        $out['exposed'] = team_key_is_exposed();
        $out['lostBefore'] = team_key_is_lost();
        passkey_remove($a['passkey']);
        $out['lost'] = team_key_is_lost();
        $out['next'] = team_create(make_device('Test C'), $keys);
        $out['afterNext'] = team_create(make_device('Test D'), $keys);
        $out['lostAfter'] = team_key_is_lost();
        return $out;
    },
    'hold-aeldre' => static function () use ($keys): array {
        $a = make_device('Test A');
        team_create($a, $keys);
        $good = security_e2e($a);
        tx(static fn(): int => log_append('noegle', $a['medlem'], ['hold' => 2]));
        return ['good' => $good, 'older' => security_e2e($a), 'logged' => team_key_logged()];
    },
    'hold-skiftet-imens' => static function () use ($keys): array {
        $a = make_device('Test A');
        team_create($a, $keys);
        $boxOf = static fn(int $nr): string => pack('CC', 1, $nr) . random_bytes(40);
        $day = date('Y-m-d', strtotime('-2 days', now()) ?: 0);
        $daysOf = static fn(int $nr): array => [$day => ['rev' => 0, 'box' => $boxOf($nr)]];
        $draft = bin2hex(random_bytes(16));
        $conn = stats_db(true);
        return [
            'oldDraft' => draft_save($draft, 0, $boxOf(2), $a),
            'draft' => draft_save($draft, 0, $boxOf(1), $a),
            'oldDay' => stats_save($conn, 2, $daysOf(2), [], now()),
            'day' => stats_save($conn, 1, $daysOf(1), [], now()),
        ];
    },
    'kort-kender' => static function (array $in): bool {
        $key = b64u_decode($in['ed']);
        return publish_map_knows(['nr' => $in['nr'], 'ed' => $key, 'ml' => '']);
    },
    'rod-passer' => static function (): array {
        [$member] = make_member('Test A');
        $good = str_repeat('a', 64);
        $forged = str_repeat('b', 64);
        $edition = static fn(string $root): mixed => tx(
            static fn() => db_run(
                'INSERT OR REPLACE INTO udgivelse (nr, tid, medlem, rod, noegle, antal, log)
                 VALUES (1, 1, ?, ?, 1, 1, ?)',
                [$member, $root, str_repeat('0', 64)],
            ),
        );
        $edition($good);
        tx(static fn(): int => log_append('udgiv', $member, ['nr' => 1, 'rod' => $good]));
        $out = ['good' => publish_root_fits(1, $good), 'forged' => publish_root_fits(1, $forged)];
        $edition($forged);
        return $out + ['tableChanged' => publish_root_fits(1, $forged)];
    },
];
