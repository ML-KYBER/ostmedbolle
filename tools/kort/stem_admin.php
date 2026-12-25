<?php
declare(strict_types=1);

date_default_timezone_set('Europe/Copenhagen');
$f = (getenv('BMO_DATA') ?: getenv('HOME') . '/data') . '/stem.sqlite';
if (!is_file($f)) {
    exit("Ingen database: $f\n");
}
$db = new PDO('sqlite:' . $f, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout = 5000');
$cmd = $argv[1] ?? 'rapport';

if ($cmd === 'rapport') {
    foreach (
        $db->query('SELECT DISTINCT runde FROM stemme ORDER BY runde')->fetchAll(PDO::FETCH_COLUMN)
        as $r
    ) {
        echo "Runde $r, stemmer pr. sted\n";
        $q = $db->prepare(
            'SELECT sted, COUNT(*) n FROM stemme WHERE runde = ? GROUP BY sted ORDER BY n DESC, MAX(tid) ASC',
        );
        $q->execute([$r]);
        foreach ($q->fetchAll() as $x) {
            printf("  %-34s %4d\n", $x['sted'], $x['n']);
        }
        echo "\nStemmer pr. dag og sted (dagen for seneste ændring)\n";
        $q = $db->prepare(
            'SELECT dag, sted, COUNT(*) n FROM stemme WHERE runde = ? GROUP BY dag, sted ORDER BY dag DESC, n DESC',
        );
        $q->execute([$r]);
        foreach ($q->fetchAll() as $x) {
            printf(
                "  %s  %-34s %4d%s\n",
                $x['dag'],
                $x['sted'],
                $x['n'],
                $x['n'] >= 15 ? '  <- mange' : '',
            );
        }
        echo "\n";
    }
    echo "Afsluttede runder\n";
    foreach (
        $db->query('SELECT runde, sted, stemmer FROM resultat WHERE plads = 1 ORDER BY runde DESC')
        as $x
    ) {
        printf("  %s  %-34s %4d\n", $x['runde'], $x['sted'], $x['stemmer']);
    }
    exit();
}

if ($cmd === 'resultat' && isset($argv[2])) {
    $q = $db->prepare(
        'SELECT plads, sted, stemmer FROM resultat WHERE runde = ? ORDER BY plads LIMIT 20',
    );
    $q->execute([$argv[2]]);
    foreach ($q->fetchAll() as $x) {
        printf("  %2d  %-34s %4d\n", $x['plads'], $x['sted'], $x['stemmer']);
    }
    exit();
}

if ($cmd === 'slet' && isset($argv[2], $argv[3])) {
    $runde = $db->query('SELECT MAX(runde) FROM stemme')->fetchColumn();
    $sql = 'FROM stemme WHERE runde = ? AND sted = ? AND dag = ?';
    $arg = [$runde, $argv[2], $argv[3]];
    $q = $db->prepare("SELECT COUNT(*) $sql");
    $q->execute($arg);
    $n = (int) $q->fetchColumn();
    if (!in_array('--ja', $argv, true)) {
        exit("$n stemmer i runde $runde passer. Kør igen med --ja for at slette dem.\n");
    }
    $db->prepare("DELETE $sql")->execute($arg);
    exit("$n slettet.\n");
}

exit("Brug: rapport | resultat <runde> | slet <sted> <YYYY-MM-DD> [--ja]\n");
