<?php
declare(strict_types=1);

const SAME_GRADES_FROM = 5;
const DAYS_BACK = 14;

date_default_timezone_set('Europe/Copenhagen');

$file = (getenv('BMO_DATA') ?: getenv('HOME') . '/data') . '/bedom.sqlite';
if (!is_file($file)) {
    stop("no database: $file");
}
$db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout = 5000');

$words = array_values(array_diff(array_slice($_SERVER['argv'], 1), ['--yes']));
$command = $words[0] ?? 'report';
$isSure = in_array('--yes', $_SERVER['argv'], true);

match (true) {
    $command === 'report' => report_ratings($db, (int) ($words[1] ?? DAYS_BACK)),
    $command === 'remove' && isset($words[2]) => remove_ratings(
        $db,
        $words[1],
        $words[2],
        $words[3] ?? null,
        $isSure,
    ),
    default => stop(
        "usage: ratings.php report [DAYS] | remove PLACE YYYY-MM-DD [BUN,CHEESE,BUTTER] [--yes]\nOn the server: ssh ostmedbolle php -- report < tools/server/ratings.php",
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

function report_ratings(PDO $db, int $days): void
{
    report_places($db);
    report_days($db, date('Y-m-d', (int) strtotime("-$days days")));
}

function report_places(PDO $db): void
{
    echo "Ratings per place\n";
    $places = rows(
        $db,
        'SELECT sted, COUNT(*) n, AVG(bmo) snit, MIN(oprettet) foerst
         FROM bedom
         GROUP BY sted
         ORDER BY n DESC',
    );
    foreach ($places as $row) {
        printf(
            "  %-28s %4d  mean %.2f  first %s\n",
            $row['sted'],
            $row['n'],
            $row['snit'],
            $row['foerst'],
        );
    }
}

function report_days(PDO $db, string $from): void
{
    echo "\nNew per day since $from, from five on with the grades most of them share\n";
    $days = rows(
        $db,
        'SELECT oprettet, sted, COUNT(*) n
         FROM bedom
         WHERE oprettet >= ?
         GROUP BY oprettet, sted
         ORDER BY oprettet DESC, n DESC',
        [$from],
    );
    foreach ($days as $row) {
        $same =
            $row['n'] >= SAME_GRADES_FROM ? same_grades($db, $row['oprettet'], $row['sted']) : '';
        printf("  %s  %-28s %4d%s\n", $row['oprettet'], $row['sted'], $row['n'], $same);
    }
}

function same_grades(PDO $db, string $day, string $place): string
{
    [$most] = rows(
        $db,
        'SELECT bolle, ost, smor, COUNT(*) n
         FROM bedom
         WHERE oprettet = ? AND sted = ?
         GROUP BY bolle, ost, smor
         ORDER BY n DESC
         LIMIT 1',
        [$day, $place],
    );
    return sprintf(
        '  <- %d with %d,%d,%d',
        $most['n'],
        $most['bolle'],
        $most['ost'],
        $most['smor'],
    );
}

function remove_ratings(PDO $db, string $place, string $day, ?string $grades, bool $isSure): void
{
    $where = 'FROM bedom WHERE sted = ? AND oprettet = ?';
    $values = [$place, $day];
    if ($grades !== null) {
        $where .= ' AND bolle = ? AND ost = ? AND smor = ?';
        $values = [...$values, ...three_grades($grades)];
    }
    $count = rows($db, "SELECT COUNT(*) AS n $where", $values)[0]['n'];
    if (!$isSure) {
        echo "$count ratings match. Say it again with --yes to remove them.\n";
        return;
    }
    rows($db, "DELETE $where", $values);
    echo "$count removed\n";
}

/** @return list<int> */
function three_grades(string $text): array
{
    $grades = array_map(intval(...), explode(',', $text));
    return count($grades) === 3 ? $grades : stop('grades are written BUN,CHEESE,BUTTER');
}
