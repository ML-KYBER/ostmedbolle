<?php
declare(strict_types=1);

require_once __DIR__ . '/publish-check.php';
require_once __DIR__ . '/security-tls.php';
require_once __DIR__ . '/stats.php';

const SECURITY_SAMPLE = 20;
const SECURITY_BACKUP_DAYS = 8;
const SECURITY_BACKUP_MAGIC = "BMOS\x01";
const SECURITY_MONTHS = [
    'jan.',
    'feb.',
    'mar.',
    'apr.',
    'maj',
    'jun.',
    'jul.',
    'aug.',
    'sep.',
    'okt.',
    'nov.',
    'dec.',
];

function security_row(string $id, ?bool $ok, string $stat): array
{
    return ['id' => $id, 'ok' => $ok, 'stat' => $stat];
}

function security_count(int $n, string $one, string $many): string
{
    return number_format($n, 0, ',', '.') . ' ' . ($n === 1 ? $one : $many);
}

function security_day(int $time): string
{
    $text = (int) date('j', $time) . '. ' . SECURITY_MONTHS[(int) date('n', $time) - 1];
    return date('Y', $time) === date('Y', now()) ? $text : $text . ' ' . date('Y', $time);
}

function security_when(int $time): string
{
    $days = intdiv(max(0, now() - $time), 86400);
    if ($days === 0) {
        return 'i dag ' . date('H.i', $time);
    }
    return $days === 1 ? 'i går ' . date('H.i', $time) : 'for ' . $days . ' dage siden';
}

function security_login(): array
{
    $from = 'FROM passkey p JOIN medlem m ON m.id = p.medlem WHERE m.fjernet IS NULL';
    $keys = (int) db_run('SELECT COUNT(*) ' . $from)->fetchColumn();
    $members = (int) db_run('SELECT COUNT(DISTINCT p.medlem) ' . $from)->fetchColumn();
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

function security_cells(): array
{
    $pairs = [];
    $total = 0;
    foreach (SEALED_COLUMNS as $table => [$idColumn, $columns]) {
        foreach ($columns as $column) {
            $count = (int) db_run(
                'SELECT COUNT(*) FROM "' . $table . '" WHERE "' . $column . '" IS NOT NULL',
            )->fetchColumn();
            if ($count > 0) {
                $pairs[] = [$table, $idColumn, $column, $total, $count];
                $total += $count;
            }
        }
    }
    $wanted = [];
    if ($total <= SECURITY_SAMPLE) {
        $wanted = $total === 0 ? [] : range(0, $total - 1);
    } else {
        while (count($wanted) < SECURITY_SAMPLE) {
            $wanted[random_int(0, $total - 1)] = true;
        }
        $wanted = array_keys($wanted);
    }
    $cells = [];
    foreach ($wanted as $index) {
        foreach ($pairs as [$table, $idColumn, $column, $start, $count]) {
            if ($index >= $start && $index < $start + $count) {
                $row = db_run(
                    'SELECT "' .
                        $idColumn .
                        '" AS i, "' .
                        $column .
                        '" AS v FROM "' .
                        $table .
                        '" WHERE "' .
                        $column .
                        '" IS NOT NULL ORDER BY rowid LIMIT 1 OFFSET ?',
                    [$index - $start],
                )->fetch();
                if ($row !== false) {
                    $cells[] = [$table, $column, (string) $row['i'], $row['v']];
                }
                break;
            }
        }
    }
    return [$cells, $total];
}

function security_data(): array
{
    [$cells, $total] = security_cells();
    $failed = 0;
    foreach ($cells as [$table, $column, $id, $blob]) {
        try {
            open_sealed($table, $column, $id, $blob);
        } catch (Throwable) {
            $failed++;
        }
    }
    if ($failed > 0) {
        return security_row(
            'data',
            false,
            security_count($failed, 'værdi', 'værdier') .
                ' af ' .
                count($cells) .
                ' kunne ikke åbnes',
        );
    }
    try {
        $round = open_sealed(
            'selvtest',
            'v',
            '1',
            seal('selvtest', 'v', '1', ['bolle' => 1.5]),
        ) === ['bolle' => 1.5];
    } catch (Throwable) {
        $round = false;
    }
    if (!$round) {
        return security_row('data', false, 'Forsegling og åbning af en prøveværdi virker ikke');
    }
    $version = key_version();
    $made = @filemtime(keys_dir() . '/master-' . $version . '.key');
    $from = $made === false ? '' : ' fra ' . security_day($made);
    $opened =
        $total <= SECURITY_SAMPLE
            ? 'alle ' . count($cells) . ' værdier åbnede'
            : count($cells) . ' stikprøver åbnede';
    return security_row('data', true, ucfirst($opened) . ', nøgle version ' . $version . $from);
}

function security_log(): array
{
    $verdict = log_verify();
    $head = $verdict['hel'] === true ? publish_heads(publish_file_head()) : null;
    if ($head !== null) {
        return security_row(
            'logbog',
            false,
            'Logbogen passer ikke med det, udgivelse ' . $head . ' har underskrevet',
        );
    }
    if ($verdict['hel'] === true) {
        return security_row(
            'logbog',
            true,
            security_count((int) $verdict['antal'], 'linje', 'linjer') . ', kæden er hel',
        );
    }
    return security_row('logbog', false, 'Kæden er brudt ved linje ' . (int) $verdict['brud']);
}

function security_backup(): array
{
    if (db_run('SELECT 1 FROM meta WHERE k = ?', ['backup-noegle'])->fetchColumn() === false) {
        return security_row('backup', null, 'Venter på backupnøglen');
    }
    $files = glob(data_dir_ready() . '/backup/studio-*.bmo') ?: [];
    $newest = null;
    foreach ($files as $file) {
        $time = @filemtime($file);
        if ($time !== false && ($newest === null || $time > $newest[1])) {
            $newest = [$file, $time];
        }
    }
    if ($newest === null) {
        $line = security_backup_line();
        if ($line === null) {
            return security_row('backup', null, 'Venter på den første backup');
        }
        $newest = [null, $line];
    } elseif (!security_backup_file($newest[0])) {
        return security_row('backup', false, 'Den nyeste backup kan ikke genkendes');
    }
    if (now() - $newest[1] >= SECURITY_BACKUP_DAYS * 86400) {
        return security_row(
            'backup',
            false,
            'Seneste backup er ' . intdiv(now() - $newest[1], 86400) . ' dage gammel',
        );
    }
    return security_row('backup', true, 'Seneste backup ' . security_when($newest[1]));
}

function security_backup_file(string $file): bool
{
    $handle = @fopen($file, 'rb');
    if ($handle === false) {
        return false;
    }
    $head = (string) fread($handle, strlen(SECURITY_BACKUP_MAGIC));
    fclose($handle);
    return $head === SECURITY_BACKUP_MAGIC && (int) @filesize($file) > 1700;
}

function security_backup_line(): ?int
{
    foreach (
        db_run('SELECT nr, tid, tekst FROM logbog WHERE art = ? ORDER BY nr DESC', ['backup'])
        as $row
    ) {
        $detail = json_decode((string) log_text($row), true);
        if (is_array($detail) && isset($detail['fil'], $detail['stoerrelse'])) {
            return (int) $row['tid'];
        }
    }
    return null;
}

function security_e2e(array $session): array
{
    $current = db_run('SELECT MAX(nr) FROM hold')->fetchColumn();
    if ($current === null || $current === false) {
        return security_row('e2e', false, 'Der er ingen holdnøgle endnu');
    }
    $prf = (int) db_run('SELECT prf FROM passkey WHERE id = ?', [
        $session['passkey'],
    ])->fetchColumn();
    if ($prf !== 1) {
        return security_row(
            'e2e',
            null,
            'Denne enhed kan ikke bruge holdnøglen og kan ikke tjekkes her',
        );
    }
    $mine = db_run('SELECT hold_nr FROM e2e WHERE passkey = ? AND hold IS NOT NULL', [
        $session['passkey'],
    ])->fetchColumn();
    if ($mine === false || (int) $mine !== (int) $current) {
        return security_row('e2e', null, 'Denne enhed har ikke holdnøglen endnu');
    }
    return security_row('e2e', true, 'Holdnøgle version ' . (int) $current);
}

function security_published(): array
{
    $status = publish_status();
    if (!$status['fil']) {
        return $status['db'] > 0
            ? security_row('udgivelser', false, 'Den underskrevne fil mangler')
            : security_row('udgivelser', null, 'Ingen udgivelse endnu');
    }
    $check = $status['tjek'];
    if ($check === null) {
        return security_row('udgivelser', false, 'Der er ingen holdnøgle at tjekke mod');
    }
    $why =
        [
            'format' => 'Filen kan ikke læses',
            'noegle' => 'Filen er underskrevet med en anden holdnøgle',
            'ed' => 'Ed25519-underskriften passer ikke',
            'ml' => 'ML-DSA-87-underskriften passer ikke',
            'rod' => 'Træets rod passer ikke',
        ][$check['fejl'] ?? ''] ?? null;
    if ($check['fejl'] === 'pq') {
        return security_row('udgivelser', null, 'ML-DSA-87 kunne ikke tjekkes på serveren lige nu');
    }
    if ($why === null && $check['faldet'] !== []) {
        $why =
            security_count(count($check['faldet']), 'sted', 'steder') .
            ' passer ikke til deres fingeraftryk';
    } elseif ($why === null && $status['aeldre']) {
        $why = 'Filen er ældre end den seneste udgivelse';
    } elseif ($why === null && !$status['rod_db']) {
        $why = 'Filen passer ikke til udgivelsen i databasen';
    } elseif ($why === null && $status['hoved'] !== null) {
        $why = 'Logbogen passer ikke med det, udgivelse ' . $status['hoved'] . ' har underskrevet';
    }
    if ($why !== null) {
        return security_row('udgivelser', false, $why);
    }
    return security_row(
        'udgivelser',
        true,
        'Udgivelse ' .
            $check['nr'] .
            ', ' .
            security_count($check['antal'], 'sted', 'steder') .
            ', begge underskrifter passer',
    );
}

function security_guard(string $id, callable $run): array
{
    try {
        return $run();
    } catch (Throwable) {
        return security_row($id, null, 'Kunne ikke tjekkes lige nu');
    }
}

function security_checks(array $session): array
{
    return [
        security_guard('forbindelse', 'security_connection'),
        security_guard('login', 'security_login'),
        security_guard('data', 'security_data'),
        security_guard('e2e', static fn(): array => security_e2e($session)),
        security_guard('udgivelser', 'security_published'),
        security_guard('logbog', 'security_log'),
        security_guard('backup', 'security_backup'),
        security_guard('statistik', 'security_stats'),
    ];
}
