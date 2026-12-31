<?php
declare(strict_types=1);

require_once __DIR__ . '/security-data.php';
require_once __DIR__ . '/security-files.php';
require_once __DIR__ . '/security-tls.php';
require_once __DIR__ . '/stats.php';
require_once __DIR__ . '/team-keys.php';

/** @return Row */
function security_login(): array
{
    $from = 'FROM passkey p JOIN medlem m ON m.id = p.medlem WHERE m.fjernet IS NULL';
    $keys = db_int('SELECT COUNT(*) ' . $from);
    $members = db_int('SELECT COUNT(DISTINCT p.medlem) ' . $from);
    if ($keys < 1) {
        return security_row('login', false, 'Der er ingen passkeys');
    }
    return security_row(
        'login',
        true,
        security_count($members, 'medlem', 'medlemmer') .
            ', ' .
            security_count($keys, 'passkey', 'passkeys'),
    );
}

/** @return Row */
function security_log(): array
{
    $verdict = log_verify();
    $head = $verdict['hel'] ? publish_heads(publish_file_shaped()) : null;
    if ($head !== null) {
        return security_row(
            'logbog',
            false,
            'Logbogen passer ikke med det, udgivelse ' . $head . ' har underskrevet',
        );
    }
    if ($verdict['hel']) {
        return security_row(
            'logbog',
            true,
            security_count($verdict['antal'], 'linje', 'linjer') . ', kæden er hel',
        );
    }
    return security_row('logbog', false, 'Kæden er brudt ved linje ' . $verdict['brud']);
}

/**
 * @param Session $session
 * @return Row
 */
function security_e2e(array $session): array
{
    $current = db_value('SELECT MAX(nr) FROM hold');
    if ($current === null) {
        return security_row('e2e', false, 'Der er ingen holdnøgle endnu');
    }
    if (team_key_of($session['passkey']) !== (int) $current) {
        return security_row('e2e', null, 'Denne enhed har ikke holdnøglen endnu');
    }
    $newest = team_key_logged();
    if ($newest > (int) $current) {
        return security_row(
            'e2e',
            false,
            'Holdnøglen er version ' . (int) $current . ', men logbogen har version ' . $newest,
        );
    }
    if (team_key_is_exposed()) {
        return security_row(
            'e2e',
            false,
            'En enhed, der havde holdnøglen, er fjernet. Skift nøglen',
        );
    }
    $alone = count(team_key_holders()) === 1 ? '. Kun denne enhed har den' : '';
    return security_row('e2e', true, 'Holdnøgle version ' . (int) $current . $alone);
}

/** @return Row */
function security_stats(): array
{
    $conn = stats_db();
    if ($conn === null) {
        return security_row(
            'statistik',
            null,
            'Statistikken starter, når et medlem låser op første gang',
        ) + ['mangler' => true];
    }
    $pk = stats_seal_closed($conn, now());
    if ($pk === null) {
        return security_row('statistik', null, 'Statistikken har ingen nøgle endnu') + [
            'mangler' => true,
        ];
    }
    return security_row('statistik', true, 'Afsluttede timer er krypteret til holdets nøgle') + [
        'noegle' => b64u($pk),
    ];
}

/**
 * @param callable(): Row $run
 * @return Row
 */
function security_guard(string $id, callable $run): array
{
    try {
        return $run();
    } catch (Throwable) {
        return security_row($id, null, 'Kunne ikke tjekkes lige nu');
    }
}

/**
 * @param Session $session
 * @return list<Row>
 */
function security_checks(array $session): array
{
    return [
        security_guard('forbindelse', security_connection(...)),
        security_guard('login', security_login(...)),
        security_guard('data', security_data(...)),
        security_guard('e2e', static fn(): array => security_e2e($session)),
        security_guard('udgivelser', security_published(...)),
        security_guard('logbog', security_log(...)),
        security_guard('backup', security_backup(...)),
        security_guard('statistik', security_stats(...)),
    ];
}
