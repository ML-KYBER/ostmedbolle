<?php
declare(strict_types=1);

const MANY_VOTES_FROM = 15;

date_default_timezone_set('Europe/Copenhagen');
$file = (getenv('BMO_DATA') ?: getenv('HOME') . '/data') . '/stem.sqlite';
if (!is_file($file)) {
    exit("Ingen database: $file\n");
}
$db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout = 5000');

$words = array_slice($_SERVER['argv'], 1);
$command = $words[0] ?? 'rapport';
if ($command === 'rapport') {
    foreach (rows($db, 'SELECT DISTINCT runde FROM stemme ORDER BY runde') as $row) {
        report_round($db, $row['runde']);
    }
    report_winners($db);
} elseif ($command === 'resultat' && isset($words[1])) {
    report_result($db, $words[1]);
} elseif ($command === 'slet' && isset($words[1], $words[2])) {
    remove_votes($db, $words[1], $words[2], in_array('--ja', $words, true));
} else {
    exit("Brug: rapport | resultat <runde> | slet <sted> <YYYY-MM-DD> [--ja]\n");
}

/**
 * @param list<string|null> $values
 * @return array<array<string, mixed>>
 */
function rows(PDO $db, string $sql, array $values = []): array
{
    $statement = $db->prepare($sql);
    $statement->execute($values);
    return $statement->fetchAll(PDO::FETCH_ASSOC);
}

function report_round(PDO $db, string $round): void
{
    echo "Runde $round, stemmer pr. sted\n";
    $places = rows(
        $db,
        'SELECT sted, COUNT(*) n FROM stemme WHERE runde = ? GROUP BY sted ORDER BY n DESC, MAX(tid) ASC',
        [$round],
    );
    foreach ($places as $row) {
        printf("  %-34s %4d\n", $row['sted'], $row['n']);
    }
    echo "\nStemmer pr. dag og sted (dagen for seneste ændring)\n";
    $days = rows(
        $db,
        'SELECT dag, sted, COUNT(*) n FROM stemme WHERE runde = ? GROUP BY dag, sted ORDER BY dag DESC, n DESC',
        [$round],
    );
    foreach ($days as $row) {
        $many = $row['n'] >= MANY_VOTES_FROM ? '  <- mange' : '';
        printf("  %s  %-34s %4d%s\n", $row['dag'], $row['sted'], $row['n'], $many);
    }
    echo "\n";
}

function report_winners(PDO $db): void
{
    echo "Afsluttede runder\n";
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

function remove_votes(PDO $db, string $place, string $day, bool $sure): void
{
    $round = rows($db, 'SELECT MAX(runde) AS runde FROM stemme')[0]['runde'];
    $where = 'FROM stemme WHERE runde = ? AND sted = ? AND dag = ?';
    $values = [$round, $place, $day];
    $count = rows($db, "SELECT COUNT(*) AS n $where", $values)[0]['n'];
    if (!$sure) {
        exit("$count stemmer i runde $round passer. Kør igen med --ja for at slette dem.\n");
    }
    rows($db, "DELETE $where", $values);
    echo "$count slettet.\n";
}
