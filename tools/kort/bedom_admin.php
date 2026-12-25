<?php
declare(strict_types=1);

const SAME_GRADES_FROM = 5;

date_default_timezone_set('Europe/Copenhagen');
$file = (getenv('BMO_DATA') ?: getenv('HOME') . '/data') . '/bedom.sqlite';
if (!is_file($file)) {
    exit("Ingen database: $file\n");
}
$db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout = 5000');

$words = array_slice($_SERVER['argv'], 1);
$command = $words[0] ?? 'rapport';
if ($command === 'rapport') {
    report_places($db);
    report_days($db, date('Y-m-d', (int) strtotime('-' . (int) ($words[1] ?? 14) . ' days')));
} elseif ($command === 'slet' && isset($words[1], $words[2])) {
    remove_ratings($db, $words[1], $words[2], array_slice($words, 3));
} else {
    exit("Brug: rapport [dage] | slet <sted> <dato> [bolle,ost,smor] [--ja]\n");
}

function report_places(PDO $db): void
{
    echo "Bedømmelser pr. sted\n";
    $places = $db->prepare(
        'SELECT sted, COUNT(*) n, AVG(bmo) snit, MIN(oprettet) forst FROM bedom GROUP BY sted ORDER BY n DESC',
    );
    $places->execute();
    foreach ($places as $row) {
        printf(
            "  %-28s %4d  snit %.2f  først %s\n",
            $row['sted'],
            $row['n'],
            $row['snit'],
            $row['forst'],
        );
    }
}

function report_days(PDO $db, string $from): void
{
    echo "\nNye pr. dag siden $from (5 eller flere får de hyppigste ens karakterer med)\n";
    $days = $db->prepare(
        'SELECT oprettet, sted, COUNT(*) n FROM bedom WHERE oprettet >= ? GROUP BY oprettet, sted ORDER BY oprettet DESC, n DESC',
    );
    $days->execute([$from]);
    foreach ($days->fetchAll() as $row) {
        $same =
            $row['n'] >= SAME_GRADES_FROM ? same_grades($db, $row['oprettet'], $row['sted']) : '';
        printf("  %s  %-28s %4d%s\n", $row['oprettet'], $row['sted'], $row['n'], $same);
    }
}

function same_grades(PDO $db, string $day, string $place): string
{
    $grades = $db->prepare(
        'SELECT bolle, ost, smor, COUNT(*) n FROM bedom WHERE oprettet = ? AND sted = ? GROUP BY bolle, ost, smor ORDER BY n DESC LIMIT 1',
    );
    $grades->execute([$day, $place]);
    $most = $grades->fetch();
    return sprintf('  <- %d med %d,%d,%d', $most['n'], $most['bolle'], $most['ost'], $most['smor']);
}

/** @param array<string> $rest */
function remove_ratings(PDO $db, string $place, string $day, array $rest): void
{
    $where = 'FROM bedom WHERE sted = ? AND oprettet = ?';
    $values = [$place, $day];
    $given = array_values(array_diff($rest, ['--ja']));
    if ($given) {
        $grades = array_map(intval(...), explode(',', $given[0]));
        if (count($grades) !== 3) {
            exit("Karakterer skrives bolle,ost,smor\n");
        }
        $where .= ' AND bolle = ? AND ost = ? AND smor = ?';
        $values = [...$values, ...$grades];
    }
    $matching = $db->prepare("SELECT COUNT(*) $where");
    $matching->execute($values);
    $count = (int) $matching->fetchColumn();
    if (!in_array('--ja', $rest, true)) {
        exit("$count bedømmelser passer. Kør igen med --ja for at slette dem.\n");
    }
    $db->prepare("DELETE $where")->execute($values);
    echo "$count slettet.\n";
}
