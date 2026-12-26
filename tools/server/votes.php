<?php
declare(strict_types=1);

const MANY_VOTES_FROM = 15;

date_default_timezone_set('Europe/Copenhagen');

$file = (getenv('BMO_DATA') ?: getenv('HOME') . '/data') . '/stem.sqlite';
if (!is_file($file)) {
    stop("no database: $file");
}
$db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout = 5000');

$words = array_slice($_SERVER['argv'], 1);
$command = $words[0] ?? 'report';
$isSure = in_array('--yes', $words, true);

match (true) {
    $command === 'report' => report_votes($db),
    $command === 'result' && isset($words[1]) => report_result($db, $words[1]),
    $command === 'remove' && isset($words[2]) => remove_votes($db, $words[1], $words[2], $isSure),
    default => stop(
        "usage: votes.php report | result ROUND | remove PLACE YYYY-MM-DD [--yes]\nOn the server: ssh ostmedbolle php -- report < tools/server/votes.php",
    ),
};

function stop(string $text): never
{
    fwrite(STDERR, $text . "\n");
    exit(1);
}

/**
 * @param list<string|int|null> $values
 * @return array<array<string, mixed>>
 */
function rows(PDO $db, string $sql, array $values = []): array
{
    $statement = $db->prepare($sql);
    $statement->execute($values);
    return $statement->fetchAll(PDO::FETCH_ASSOC);
}

function report_votes(PDO $db): void
{
    foreach (rows($db, 'SELECT DISTINCT runde FROM stemme ORDER BY runde') as $row) {
        report_round($db, $row['runde']);
    }
    report_winners($db);
}

function report_round(PDO $db, string $round): void
{
    echo "Round $round, votes per place\n";
    $places = rows(
        $db,
        'SELECT sted, COUNT(*) n
         FROM stemme
         WHERE runde = ?
         GROUP BY sted
         ORDER BY n DESC, MAX(tid) ASC',
        [$round],
    );
    foreach ($places as $row) {
        printf("  %-34s %4d\n", $row['sted'], $row['n']);
    }
    echo "\nVotes per day and place, by the day of the last change\n";
    $days = rows(
        $db,
        'SELECT dag, sted, COUNT(*) n
         FROM stemme
         WHERE runde = ?
         GROUP BY dag, sted
         ORDER BY dag DESC, n DESC',
        [$round],
    );
    foreach ($days as $row) {
        $many = $row['n'] >= MANY_VOTES_FROM ? '  <- many' : '';
        printf("  %s  %-34s %4d%s\n", $row['dag'], $row['sted'], $row['n'], $many);
    }
    echo "\n";
}

function report_winners(PDO $db): void
{
    echo "Rounds that are over\n";
    $winners = 'SELECT runde, sted, stemmer FROM resultat WHERE plads = 1 ORDER BY runde DESC';
    foreach (rows($db, $winners) as $row) {
        printf("  %s  %-34s %4d\n", $row['runde'], $row['sted'], $row['stemmer']);
    }
}

function report_result(PDO $db, string $round): void
{
    $result = 'SELECT plads, sted, stemmer FROM resultat WHERE runde = ? ORDER BY plads LIMIT 20';
    foreach (rows($db, $result, [$round]) as $row) {
        printf("  %2d  %-34s %4d\n", $row['plads'], $row['sted'], $row['stemmer']);
    }
}

function remove_votes(PDO $db, string $place, string $day, bool $isSure): void
{
    $round = rows($db, 'SELECT MAX(runde) AS runde FROM stemme')[0]['runde'];
    $where = 'FROM stemme WHERE runde = ? AND sted = ? AND dag = ?';
    $values = [$round, $place, $day];
    $count = rows($db, "SELECT COUNT(*) AS n $where", $values)[0]['n'];
    if (!$isSure) {
        echo "$count votes in round $round match. Say it again with --yes to remove them.\n";
        return;
    }
    rows($db, "DELETE $where", $values);
    echo "$count removed\n";
}
