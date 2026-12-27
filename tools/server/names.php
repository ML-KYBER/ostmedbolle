<?php
declare(strict_types=1);

date_default_timezone_set('Europe/Copenhagen');

$home = (string) getenv('HOME');
$folder = getenv('BMO_DATA') ?: "$home/data";
if (!is_dir($folder)) {
    stop("no data folder: $folder");
}
putenv("BMO_DATA=$folder");

$here = __DIR__ . '/../../site/api';
$api = getenv('BMO_API') ?: (is_file("$here/score.php") ? $here : "$home/public_html/api");
require $api . '/lib/name-owners.php';

$words = array_slice($_SERVER['argv'], 1);
$command = $words[0] ?? '';
$names = names_database();

match (true) {
    $command === 'list' => list_names($names),
    $command === 'remove' && count($words) === 2 => remove_name($names, $words[1]),
    $command === 'free' && count($words) === 2 => free_name($names, $words[1]),
    $command === 'rename' && count($words) === 3 => rename_name($names, $words[1], $words[2]),
    $command === 'expire' => expire_all($names),
    default => stop(
        "usage: names.php list | remove NAME | free NAME | rename NAME NEW | expire\nOn the server: ssh ostmedbolle php -- list < tools/server/names.php",
    ),
};

function stop(string $text): never
{
    fwrite(STDERR, $text . "\n");
    exit(1);
}

function list_names(PDO $names): void
{
    $owners = [];
    $sql = 'SELECT navn, kode, oprettet, sidst FROM navne ORDER BY sidst DESC';
    foreach (query($names, $sql) as $row) {
        $owners[$row['kode']] ??= count($owners) + 1;
        printf(
            "%-12s  owner %-4d  made %s  last used %s\n",
            $row['navn'],
            $owners[$row['kode']],
            date('Y-m-d', (int) $row['oprettet']),
            date('Y-m-d', (int) $row['sidst']),
        );
    }
}

/** @return array<string, mixed> */
function known_name(PDO $names, string $name): array
{
    return name_owner($names, name_fold($name)) ?? stop("no such name: $name");
}

function remove_name(PDO $names, string $name): void
{
    $row = known_name($names, $name);
    $own = fn(array $score): bool => name_fold($score['n']) === $row['fold'];
    change_or_stop(fn(array $scores): array => scores_without($scores, $own));
    query($names, 'DELETE FROM navne WHERE id = ?', [$row['id']]);
    echo "removed: {$row['navn']} and its scores\n";
}

function free_name(PDO $names, string $name): void
{
    $row = known_name($names, $name);
    query($names, 'DELETE FROM navne WHERE id = ?', [$row['id']]);
    echo "free: {$row['navn']}, its scores have no owner\n";
}

function rename_name(PDO $names, string $from, string $to): void
{
    $row = known_name($names, $from);
    $name = name_clean($to) ?? stop("not a name: $to");
    $fold = name_fold($name);
    if ($fold !== $row['fold'] && name_owner($names, $fold) !== null) {
        stop("taken: $name");
    }
    change_or_stop(function (array $scores) use ($row, $name): array {
        foreach (score_keys($scores) as $key) {
            foreach ($scores[$key] as $i => $score) {
                if (name_fold($score['n']) === $row['fold']) {
                    $scores[$key][$i]['n'] = $name;
                }
            }
        }
        return $scores;
    });
    $sql = 'UPDATE navne SET fold = ?, navn = ? WHERE id = ?';
    query($names, $sql, [$fold, $name, $row['id']]);
    echo "renamed: {$row['navn']} to $name\n";
}

function expire_all(PDO $names): void
{
    $count = 'SELECT COUNT(*) FROM navne';
    $before = query_int($names, $count);
    $expire = fn(array $scores): array => expire_names_now($names, $scores, time());
    transaction($names, fn() => change_or_stop($expire));
    echo 'expired: ' . ($before - query_int($names, $count)) . " names\n";
}

/** @param callable(array<mixed>): array<mixed> $change */
function change_or_stop(callable $change): void
{
    try {
        change_scores($change);
    } catch (Refusal) {
        stop('scores.json could not be written');
    }
}
