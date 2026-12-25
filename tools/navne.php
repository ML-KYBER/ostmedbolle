<?php
declare(strict_types=1);

date_default_timezone_set('Europe/Copenhagen');

$home = (string) getenv('HOME');
$api =
    getenv('BMO_API') ?:
    (is_file(__DIR__ . '/../site/api/_navne.php')
        ? __DIR__ . '/../site/api'
        : $home . '/public_html/api');
require $api . '/_navne.php';

function data_dir(): string
{
    $d = getenv('BMO_DATA') ?: (string) getenv('HOME') . '/data';
    if (!is_dir($d)) {
        fwrite(STDERR, "ingen datamappe: $d\n");
        exit(1);
    }
    return $d;
}

function stop(string $text): never
{
    fwrite(STDERR, $text . "\n");
    exit(1);
}

function owned(PDO $db, string $name): array
{
    return name_owner($db, name_fold($name)) ?? stop("intet navn: $name");
}

function rewrite_or_fail(callable $edit): void
{
    if (!scores_rewrite($edit)) {
        stop('scores.json kunne ikke skrives');
    }
}

$args = array_slice($_SERVER['argv'], 1);
$cmd = $args[0] ?? '';
$db = names_db();

if ($cmd === 'list') {
    $keys = [];
    foreach (
        $db->query('SELECT navn, kode, oprettet, sidst FROM navne ORDER BY sidst DESC')
        as $r
    ) {
        $keys[$r['kode']] ??= count($keys) + 1;
        printf(
            "%-12s  ejer %-4d  oprettet %s  sidst %s\n",
            $r['navn'],
            $keys[$r['kode']],
            date('Y-m-d', (int) $r['oprettet']),
            date('Y-m-d', (int) $r['sidst']),
        );
    }
    exit(0);
}

if ($cmd === 'remove' && count($args) === 2) {
    $row = owned($db, $args[1]);
    rewrite_or_fail(fn($s) => scores_without($s, fn($r) => name_fold($r['n']) === $row['fold']));
    $db->prepare('DELETE FROM navne WHERE id = ?')->execute([$row['id']]);
    echo "slettet: {$row['navn']} og dets scores\n";
    exit(0);
}

if ($cmd === 'free' && count($args) === 2) {
    $row = owned($db, $args[1]);
    $db->prepare('DELETE FROM navne WHERE id = ?')->execute([$row['id']]);
    echo "frit: {$row['navn']}, dets scores står uden ejer\n";
    exit(0);
}

if ($cmd === 'rename' && count($args) === 3) {
    $row = owned($db, $args[1]);
    $name = name_clean($args[2]) ?? stop("ugyldigt navn: {$args[2]}");
    $fold = name_fold($name);
    if ($fold !== $row['fold'] && name_owner($db, $fold)) {
        stop("optaget: $name");
    }
    $edit = function (array $s) use ($row, $name): array {
        foreach (score_lists($s) as $k) {
            foreach ($s[$k] as $i => $r) {
                if (name_fold($r['n']) === $row['fold']) {
                    $s[$k][$i]['n'] = $name;
                }
            }
        }
        return $s;
    };
    rewrite_or_fail($edit);
    $db->prepare('UPDATE navne SET fold = ?, navn = ? WHERE id = ?')->execute([
        $fold,
        $name,
        $row['id'],
    ]);
    echo "omdøbt: {$row['navn']} til $name\n";
    exit(0);
}

if ($cmd === 'expire') {
    $before = (int) $db->query('SELECT COUNT(*) FROM navne')->fetchColumn();
    rewrite_or_fail(fn($s) => names_expire($db, $s, time(), true));
    $after = (int) $db->query('SELECT COUNT(*) FROM navne')->fetchColumn();
    echo 'udløbet: ' . ($before - $after) . " navne\n";
    exit(0);
}

stop(
    "brug: navne.php list | remove NAVN | free NAVN | rename NAVN NYT | expire\nPå serveren: ssh ostmedbolle php -- list < tools/navne.php",
);
