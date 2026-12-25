<?php
declare(strict_types=1);

date_default_timezone_set('Europe/Copenhagen');
$f = (getenv('BMO_DATA') ?: getenv('HOME') . '/data') . '/bedom.sqlite';
if (!is_file($f)) {
    exit("Ingen database: $f\n");
}
$db = new PDO('sqlite:' . $f, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout = 5000');
$cmd = $argv[1] ?? 'rapport';

if ($cmd === 'rapport') {
    $fra = date('Y-m-d', strtotime('-' . (int) ($argv[2] ?? 14) . ' days'));
    echo "Bedømmelser pr. sted\n";
    foreach (
        $db->query(
            'SELECT sted, COUNT(*) n, AVG(bmo) snit, MIN(oprettet) forst FROM bedom GROUP BY sted ORDER BY n DESC',
        )
        as $r
    ) {
        printf("  %-28s %4d  snit %.2f  først %s\n", $r['sted'], $r['n'], $r['snit'], $r['forst']);
    }
    echo "\nNye pr. dag siden $fra (5 eller flere får de hyppigste ens karakterer med)\n";
    $q = $db->prepare(
        'SELECT oprettet, sted, COUNT(*) n FROM bedom WHERE oprettet >= ? GROUP BY oprettet, sted ORDER BY oprettet DESC, n DESC',
    );
    $q->execute([$fra]);
    $ens = $db->prepare(
        'SELECT bolle, ost, smor, COUNT(*) n FROM bedom WHERE oprettet = ? AND sted = ? GROUP BY bolle, ost, smor ORDER BY n DESC LIMIT 1',
    );
    foreach ($q->fetchAll() as $r) {
        $mark = '';
        if ($r['n'] >= 5) {
            $ens->execute([$r['oprettet'], $r['sted']]);
            $e = $ens->fetch();
            $mark = sprintf('  <- %d med %d,%d,%d', $e['n'], $e['bolle'], $e['ost'], $e['smor']);
        }
        printf("  %s  %-28s %4d%s\n", $r['oprettet'], $r['sted'], $r['n'], $mark);
    }
    exit();
}

if ($cmd === 'slet' && isset($argv[2], $argv[3])) {
    $sql = 'FROM bedom WHERE sted = ? AND oprettet = ?';
    $arg = [$argv[2], $argv[3]];
    $rest = array_values(array_diff(array_slice($argv, 4), ['--ja']));
    if ($rest) {
        $g = array_map('intval', explode(',', $rest[0]));
        if (count($g) !== 3) {
            exit("Karakterer skrives bolle,ost,smor\n");
        }
        $sql .= ' AND bolle = ? AND ost = ? AND smor = ?';
        $arg = array_merge($arg, $g);
    }
    $q = $db->prepare("SELECT COUNT(*) $sql");
    $q->execute($arg);
    $n = (int) $q->fetchColumn();
    if (!in_array('--ja', $argv, true)) {
        exit("$n bedømmelser passer. Kør igen med --ja for at slette dem.\n");
    }
    $db->prepare("DELETE $sql")->execute($arg);
    exit("$n slettet.\n");
}

exit("Brug: rapport [dage] | slet <sted> <dato> [bolle,ost,smor] [--ja]\n");
