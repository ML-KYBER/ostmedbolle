<?php
declare(strict_types=1);

require_once __DIR__ . '/publish-check.php';
require_once __DIR__ . '/security-rows.php';

const SECURITY_BACKUP_DAYS = 8;
const SECURITY_BACKUP_MAGIC = "BMOS\x01";
const SECURITY_PUBLISH_FAULTS = [
    'noegle' => 'Filen er underskrevet med en anden holdnøgle',
    'ed' => 'Ed25519-underskriften passer ikke',
    'ml' => 'ML-DSA-87-underskriften passer ikke',
    'rod' => 'Træets rod passer ikke',
];

/** @return Row */
function security_backup(): array
{
    if (!db_exists('SELECT 1 FROM meta WHERE k = ?', ['backup-noegle'])) {
        return security_row('backup', null, 'Venter på backupnøglen');
    }
    $newest = null;
    $time = null;
    foreach (glob(data_dir_ready() . '/backup/studio-*.bmo') ?: [] as $file) {
        $changed = @filemtime($file);
        if ($changed !== false && ($time === null || $changed > $time)) {
            $newest = $file;
            $time = $changed;
        }
    }
    if ($newest !== null && !security_backup_file($newest)) {
        return security_row('backup', false, 'Den nyeste backup kan ikke genkendes');
    }
    $time ??= security_backup_line();
    if ($time === null) {
        return security_row('backup', null, 'Venter på den første backup');
    }
    $days = intdiv(now() - $time, 86400);
    if ($days >= SECURITY_BACKUP_DAYS) {
        return security_row('backup', false, 'Seneste backup er ' . $days . ' dage gammel');
    }
    return security_row('backup', true, 'Seneste backup ' . security_when($time));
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
        $detail = log_detail($row);
        if (isset($detail['fil'], $detail['stoerrelse'])) {
            return (int) $row['tid'];
        }
    }
    return null;
}

/** @return Row */
function security_published(): array
{
    $status = publish_status();
    if (!$status['hasFile']) {
        return $status['latest'] > 0
            ? security_row('udgivelser', false, 'Den underskrevne fil mangler')
            : security_row('udgivelser', null, 'Ingen udgivelse endnu');
    }
    $check = $status['check'];
    if ($check === null) {
        return security_row('udgivelser', false, 'Der er ingen holdnøgle at tjekke mod');
    }
    $file = $check['file'];
    if ($file === null) {
        return security_row('udgivelser', false, 'Filen kan ikke læses');
    }
    if ($check['fault'] === 'pq') {
        return security_row('udgivelser', null, 'ML-DSA-87 kunne ikke tjekkes på serveren lige nu');
    }
    $why = match (true) {
        $check['fault'] !== null => SECURITY_PUBLISH_FAULTS[$check['fault']],
        $check['dropped'] !== [] => security_count(count($check['dropped']), 'sted', 'steder') .
            ' passer ikke til deres fingeraftryk',
        $status['isOlder'] => 'Filen er ældre end den seneste udgivelse',
        !$status['rootFits'] => 'Filen passer ikke til udgivelsen i databasen',
        $status['brokenHead'] !== null => 'Logbogen passer ikke med det, udgivelse ' .
            $status['brokenHead'] .
            ' har underskrevet',
        default => null,
    };
    if ($why !== null) {
        return security_row('udgivelser', false, $why);
    }
    if ($status['isOldKey']) {
        return security_row(
            'udgivelser',
            null,
            'Kortet er underskrevet, før holdet skiftede nøgle. Udgiv det igen',
        );
    }
    $places = security_count(count($file['blade']), 'sted', 'steder');
    return security_row(
        'udgivelser',
        true,
        'Udgivelse ' . $file['nr'] . ', ' . $places . ', begge underskrifter passer',
    );
}
