<?php
declare(strict_types=1);

require __DIR__ . '/_faelles.php';

const MIN_STEMMER = 10;
const TOP = 5;
const PR_TIME = 30;
const PR_DOEGN = 100;
const NY_NET = 3;
const NY_STED = 60;
const NY_ALLE = 1000;

function nu(): int
{
    return time() + (PHP_SAPI === 'cli-server' ? (int) getenv('BMO_FORSKYD') : 0);
}

function runde(int $t): array
{
    return [date('Y-m', $t), (int) strtotime(date('Y-m-t', $t) . ' 20:00:00')];
}

function kandidater(): array
{
    $s = json_decode((string) @file_get_contents(__DIR__ . '/kandidater.json'), true);
    if (!is_array($s) || !$s) {
        reply(500, ['error' => 'server']);
    }
    $anmeldt = json_decode(
        (string) @file_get_contents(data_dir() . '/studio/afledt/anmeldt.json'),
        true,
    );
    return is_array($anmeldt) ? array_diff_key($s, $anmeldt) : $s;
}

function db(): PDO
{
    $f = data_dir() . '/stem.sqlite';
    $db = new PDO('sqlite:' . $f, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000');
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() === 1) {
        return $db;
    }
    $l = fopen(data_dir() . '/stem.lock', 'c');
    flock($l, LOCK_EX);
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() !== 1) {
        @chmod($f, 0600);
        $db->exec('PRAGMA journal_mode = WAL');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS stemme (runde TEXT NOT NULL, ejer TEXT NOT NULL, sted TEXT NOT NULL, tid INTEGER NOT NULL, dag TEXT NOT NULL, PRIMARY KEY (runde, ejer))',
        );
        $db->exec('CREATE INDEX IF NOT EXISTS stemme_sted ON stemme (runde, sted, dag)');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS resultat (runde TEXT NOT NULL, sted TEXT NOT NULL, stemmer INTEGER NOT NULL, plads INTEGER NOT NULL, PRIMARY KEY (runde, sted))',
        );
        $db->exec('CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS spor (runde TEXT NOT NULL, nogle TEXT NOT NULL, antal INTEGER NOT NULL, PRIMARY KEY (runde, nogle))',
        );
        $db->exec('PRAGMA user_version = 1');
    }
    flock($l, LOCK_UN);
    fclose($l);
    return $db;
}

function afslut(PDO $db, int $now): void
{
    [$id, $slut] = runde($now);
    foreach ($db->query('SELECT DISTINCT runde FROM stemme')->fetchAll(PDO::FETCH_COLUMN) as $r) {
        if ($r === $id && $now < $slut) {
            continue;
        }
        $db->exec('BEGIN IMMEDIATE');
        $t = $db->prepare(
            'SELECT sted, COUNT(*) n FROM stemme WHERE runde = ? GROUP BY sted ORDER BY n DESC, MAX(tid) ASC',
        );
        $t->execute([$r]);
        $ind = $db->prepare(
            'INSERT OR IGNORE INTO resultat (runde, sted, stemmer, plads) VALUES (?, ?, ?, ?)',
        );
        foreach ($t->fetchAll(PDO::FETCH_NUM) as $i => [$sted, $n]) {
            $ind->execute([$r, $sted, (int) $n, $i + 1]);
        }
        $db->prepare('DELETE FROM stemme WHERE runde = ?')->execute([$r]);
        $db->prepare('DELETE FROM spor WHERE runde = ?')->execute([$r]);
        $db->exec('COMMIT');
    }
}

function tilstand(PDO $db, int $now): array
{
    [$id, $slut] = runde($now);
    $q = $db->prepare(
        'SELECT sted, COUNT(*) n FROM stemme WHERE runde = ? GROUP BY sted ORDER BY n DESC, MAX(tid) ASC',
    );
    $q->execute([$id]);
    $stemmer = array_map(fn($r) => [$r[0], (int) $r[1]], $q->fetchAll(PDO::FETCH_NUM));
    $forrige = null;
    $r = $db->query('SELECT runde FROM resultat ORDER BY runde DESC LIMIT 1')->fetchColumn();
    if ($r !== false) {
        $q = $db->prepare(
            'SELECT sted, stemmer FROM resultat WHERE runde = ? ORDER BY plads LIMIT ' . TOP,
        );
        $q->execute([$r]);
        $forrige = [
            'runde' => $r,
            'top' => array_map(fn($x) => [$x[0], (int) $x[1]], $q->fetchAll(PDO::FETCH_NUM)),
        ];
    }
    return [
        'runde' => $id,
        'slut' => $slut,
        'aaben' => $now < $slut,
        'nu' => $now,
        'stemmer' => $stemmer,
        'min' => MIN_STEMMER,
        'forrige' => $forrige,
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'POST') {
    reply(405, ['error' => 'method']);
}
$now = nu();

if ($method === 'GET') {
    try {
        $db = db();
        afslut($db, $now);
        reply(200, tilstand($db, $now));
    } catch (Throwable $e) {
        reply(500, ['error' => 'server']);
    }
}

$in = indgang();
$action = $in['action'] ?? '';

if ($action === 'start') {
    opgave('stem', $now);
}

if ($action !== 'stem' && $action !== 'fortryd') {
    reply(400, ['error' => 'input']);
}

$enhed = $in['enhed'] ?? '';
$sted = $in['sted'] ?? null;
if (!is_string($enhed) || !preg_match('/^[0-9a-f]{64}$/', $enhed)) {
    reply(400, ['error' => 'input']);
}
if ($action === 'stem') {
    if (!is_string($sted) || !isset(kandidater()[$sted])) {
        reply(400, ['error' => 'input']);
    }
}
[$id, $slut] = runde($now);
if ($now >= $slut) {
    reply(400, ['error' => 'lukket']);
}
$nonce = $action === 'stem' ? bevis('stem', $in, $now) : null;

$dag = date('Y-m-d', $now);
$net = net((string) ($_SERVER['REMOTE_ADDR'] ?? ''));
$ip = ipkode($net, $dag);
$ipr = [$ip, ipkode($net, date('Y-m-d', (int) strtotime('yesterday', $now)))];
$mig = hash_hmac('sha256', 'stem-ejer|' . $enhed . '|' . $id, secret());

try {
    $db = db();
    afslut($db, $now);
    $db->exec('BEGIN IMMEDIATE');
    $db->prepare('DELETE FROM brugt WHERE t < ?')->execute([$now - MAX_TID - 60]);
    $db->prepare('DELETE FROM rl WHERE t < ?')->execute([$now - 86400]);
    $q = $db->prepare('SELECT COUNT(*) FROM rl WHERE ip IN (?, ?) AND t > ?');
    $q->execute([...$ipr, $now - 3600]);
    $time = (int) $q->fetchColumn();
    $q->execute([...$ipr, $now - 86400]);
    if ($time >= PR_TIME || (int) $q->fetchColumn() >= PR_DOEGN) {
        $db->exec('ROLLBACK');
        reply(429, ['error' => 'rate']);
    }
    $db->prepare('INSERT INTO rl (ip, t) VALUES (?, ?)')->execute([$ip, $now]);
    $q = $db->prepare('SELECT sted FROM stemme WHERE runde = ? AND ejer = ?');
    $q->execute([$id, $mig]);
    $har = $q->fetchColumn();

    if ($action === 'fortryd') {
        $db->prepare('DELETE FROM stemme WHERE runde = ? AND ejer = ?')->execute([$id, $mig]);
        $db->exec('COMMIT');
        reply(200, tilstand($db, $now) + ['din' => null]);
    }

    $q = $db->prepare('INSERT INTO brugt (nonce, t) VALUES (?, ?) ON CONFLICT(nonce) DO NOTHING');
    $q->execute([$nonce, $now]);
    if ($q->rowCount() === 0) {
        $db->exec('ROLLBACK');
        reply(400, ['error' => 'token']);
    }
    if ($har === $sted) {
        $db->exec('COMMIT');
        reply(200, tilstand($db, $now) + ['din' => $sted]);
    }

    $q = $db->prepare('SELECT COUNT(*), SUM(sted = ?) FROM stemme WHERE runde = ? AND dag = ?');
    $q->execute([$sted, $id, $dag]);
    [$alle, $her] = array_map('intval', $q->fetch(PDO::FETCH_NUM));
    if (($har === false && $alle >= NY_ALLE) || $her >= NY_STED) {
        $db->exec('ROLLBACK');
        reply(429, ['error' => 'travlt']);
    }
    $spor = substr(hash_hmac('sha256', 'stem-spor|' . $net . '|' . $sted, secret()), 0, 32);
    $q = $db->prepare('SELECT antal FROM spor WHERE runde = ? AND nogle = ?');
    $q->execute([$id, $spor]);
    if ((int) $q->fetchColumn() >= NY_NET) {
        $db->exec('ROLLBACK');
        reply(429, ['error' => 'igen']);
    }
    $db->prepare(
        'INSERT INTO spor (runde, nogle, antal) VALUES (?, ?, 1) ON CONFLICT(runde, nogle) DO UPDATE SET antal = antal + 1',
    )->execute([$id, $spor]);
    $db->prepare(
        'INSERT INTO stemme (runde, ejer, sted, tid, dag) VALUES (?, ?, ?, ?, ?) ON CONFLICT(runde, ejer) DO UPDATE SET sted = excluded.sted, tid = excluded.tid, dag = excluded.dag',
    )->execute([$id, $mig, $sted, $now, $dag]);
    $db->exec('COMMIT');
    reply(200, tilstand($db, $now) + ['din' => $sted]);
} catch (Throwable $e) {
    reply(500, ['error' => 'server']);
}
