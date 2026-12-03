<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
date_default_timezone_set('Europe/Copenhagen');

const BITS = 18;
const MIN_TID = 4;
const MAX_TID = 1800;
const VIS_FRA = 5;
const PR_TIME = 30;
const PR_DOEGN = 100;
const PR_STED = 10;
const NY_NET = 2;
const NY_NET_DAGE = 30;
const NY_STED = 12;
const NY_ALLE = 200;
const KARAKTERER = ['bolle' => true, 'ost' => true, 'smor' => true, 'kaffe' => false, 'sodt' => false];

function data_dir(): string
{
    $d = getenv('BMO_DATA') ?: dirname(__DIR__, 2) . '/data';
    if (!is_dir($d)) {
        mkdir($d, 0700, true);
    }
    return $d;
}

function reply(int $code, array $body): never
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function secret(): string
{
    static $s = null;
    if ($s !== null) {
        return $s;
    }
    $f = data_dir() . '/secret.key';
    if (!is_file($f)) {
        $t = $f . '.' . bin2hex(random_bytes(6));
        file_put_contents($t, bin2hex(random_bytes(32)));
        chmod($t, 0600);
        @link($t, $f);
        @unlink($t);
    }
    $s = trim((string) @file_get_contents($f));
    if (strlen($s) < 32) {
        reply(500, ['error' => 'server']);
    }
    return $s;
}

function steder(): array
{
    $s = json_decode((string) @file_get_contents(__DIR__ . '/steder.json'), true);
    if (!is_array($s) || !$s) {
        reply(500, ['error' => 'server']);
    }
    return $s;
}

function db(): PDO
{
    $f = data_dir() . '/bedom.sqlite';
    $db = new PDO('sqlite:' . $f, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 5]);
    $db->exec('PRAGMA busy_timeout = 5000');
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() === 2) {
        return $db;
    }
    $l = fopen(data_dir() . '/bedom.lock', 'c');
    flock($l, LOCK_EX);
    $v = (int) $db->query('PRAGMA user_version')->fetchColumn();
    if ($v !== 2) {
        @chmod($f, 0600);
        $db->exec('PRAGMA journal_mode = WAL');
        $db->exec('CREATE TABLE IF NOT EXISTS bedom (ejer TEXT PRIMARY KEY, sted TEXT NOT NULL, bolle INTEGER NOT NULL, ost INTEGER NOT NULL, smor INTEGER NOT NULL, kaffe INTEGER, sodt INTEGER, pris INTEGER, bmo REAL NOT NULL, kit REAL, dag TEXT NOT NULL, oprettet TEXT NOT NULL)');
        if ($v === 1) {
            $db->exec("ALTER TABLE bedom ADD COLUMN oprettet TEXT NOT NULL DEFAULT ''");
            $db->exec('UPDATE bedom SET oprettet = dag');
        }
        $db->exec('CREATE INDEX IF NOT EXISTS bedom_sted ON bedom (sted)');
        $db->exec('CREATE INDEX IF NOT EXISTS bedom_ny ON bedom (oprettet)');
        $db->exec('CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, sted TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
        $db->exec('CREATE TABLE IF NOT EXISTS spor (nogle TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS spor_nogle ON spor (nogle, t)');
        $db->exec('PRAGMA user_version = 2');
    }
    flock($l, LOCK_UN);
    fclose($l);
    return $db;
}

function folk(array $v): array
{
    $n = count($v);
    if ($n < VIS_FRA) {
        return [$n, null];
    }
    sort($v);
    $cut = intdiv($n, 5);
    $v = array_slice($v, $cut, $n - 2 * $cut);
    return [$n, round(array_sum($v) / count($v), 1)];
}

function folk_for(PDO $db, string $sted): array
{
    $q = $db->prepare('SELECT bmo FROM bedom WHERE sted = ?');
    $q->execute([$sted]);
    return folk(array_map('floatval', $q->fetchAll(PDO::FETCH_COLUMN)));
}

function nuller(string $h): int
{
    $z = 0;
    for ($i = 0, $l = strlen($h); $i < $l; $i++) {
        $b = ord($h[$i]);
        if ($b === 0) {
            $z += 8;
            continue;
        }
        while (($b & 0x80) === 0) {
            $z++;
            $b <<= 1;
        }
        break;
    }
    return $z;
}

function tegn(string $p): string
{
    return hash_hmac('sha256', 'bedom|' . $p, secret());
}

function ejer(string $enhed, string $sted): string
{
    return hash_hmac('sha256', 'bedom-ejer|' . $enhed . '|' . $sted, secret());
}

function net(string $a): string
{
    $b = @inet_pton($a);
    if ($b === false || strlen($b) !== 16) {
        return $a;
    }
    if (substr($b, 0, 12) === str_repeat("\0", 10) . "\xff\xff") {
        return (string) inet_ntop(substr($b, 12));
    }
    return bin2hex(substr($b, 0, 8)) . '::/64';
}

function ipkode(string $net, string $dag): string
{
    return substr(hash_hmac('sha256', $net, hash_hmac('sha256', 'bedom-ip|' . $dag, secret(), true)), 0, 32);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'POST') {
    reply(405, ['error' => 'method']);
}

if ($method === 'GET') {
    try {
        $ud = [];
        $alle = [];
        foreach (db()->query('SELECT sted, bmo FROM bedom') as $r) {
            $alle[$r['sted']][] = (float) $r['bmo'];
        }
        foreach ($alle as $sted => $v) {
            $ud[$sted] = folk($v);
        }
        reply(200, ['steder' => (object) $ud, 'fra' => VIS_FRA]);
    } catch (Throwable $e) {
        reply(500, ['error' => 'server']);
    }
}

$origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
$site = (string) ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '');
$type = (string) ($_SERVER['CONTENT_TYPE'] ?? '');
$self = ((($_SERVER['HTTPS'] ?? 'off') !== 'off' && ($_SERVER['HTTPS'] ?? '') !== '') ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
if (($origin !== '' && $origin !== $self) || ($site !== '' && $site !== 'same-origin') || stripos($type, 'application/json') !== 0) {
    reply(403, ['error' => 'origin']);
}
$in = json_decode((string) file_get_contents('php://input', false, null, 0, 4096), true, 4);
if (!is_array($in)) {
    reply(400, ['error' => 'input']);
}
$action = $in['action'] ?? '';
$now = time();

if ($action === 'start') {
    $p = 'v1.' . bin2hex(random_bytes(8)) . '.' . $now . '.' . BITS;
    reply(200, ['c' => $p . '.' . tegn($p), 'bits' => BITS]);
}

if ($action !== 'bedom' && $action !== 'slet') {
    reply(400, ['error' => 'input']);
}

$enhed = $in['enhed'] ?? '';
$sted = $in['sted'] ?? '';
$liste = steder();
if (!is_string($enhed) || !preg_match('/^[0-9a-f]{64}$/', $enhed) || !is_string($sted) || !isset($liste[$sted])) {
    reply(400, ['error' => 'input']);
}

$k = [];
$pris = null;
if ($action === 'bedom') {
    if ($liste[$sted] !== 1) {
        reply(400, ['error' => 'lukket']);
    }
    $g = $in['k'] ?? null;
    if (!is_array($g) || array_diff_key($g, KARAKTERER)) {
        reply(400, ['error' => 'input']);
    }
    foreach (KARAKTERER as $navn => $kraevet) {
        $v = $g[$navn] ?? null;
        if ($v === null && !$kraevet) {
            $k[$navn] = null;
            continue;
        }
        if (!is_int($v) || $v < 1 || $v > 6) {
            reply(400, ['error' => 'input']);
        }
        $k[$navn] = $v;
    }
    $pris = $in['pris'] ?? null;
    if ($pris !== null && (!is_int($pris) || $pris < 5 || $pris > 250)) {
        reply(400, ['error' => 'input']);
    }
    $c = $in['c'] ?? '';
    $n = $in['n'] ?? null;
    $d = explode('.', is_string($c) ? $c : '');
    if (count($d) !== 5 || $d[0] !== 'v1' || $d[3] !== (string) BITS || !hash_equals(tegn(implode('.', array_slice($d, 0, 4))), $d[4])) {
        reply(400, ['error' => 'token']);
    }
    $alder = $now - (int) $d[2];
    if ($alder < MIN_TID) {
        reply(400, ['error' => 'tid']);
    }
    if ($alder > MAX_TID) {
        reply(400, ['error' => 'token']);
    }
    if (!is_int($n) || $n < 0 || $n > 4294967295 || nuller(hash('sha256', $c . ':' . $n, true)) < BITS) {
        reply(400, ['error' => 'arbejde']);
    }
}

$dag = date('Y-m-d', $now);
$net = net((string) ($_SERVER['REMOTE_ADDR'] ?? ''));
$ip = ipkode($net, $dag);
$ipr = [$ip, ipkode($net, date('Y-m-d', (int) strtotime('yesterday', $now)))];

try {
    $db = db();
    $db->exec('BEGIN IMMEDIATE');
    $db->prepare('DELETE FROM brugt WHERE t < ?')->execute([$now - MAX_TID - 60]);
    $db->prepare('DELETE FROM rl WHERE t < ?')->execute([$now - 86400]);
    $db->prepare('DELETE FROM spor WHERE t < ?')->execute([$now - NY_NET_DAGE * 86400]);
    $q = $db->prepare('SELECT COUNT(*) FROM rl WHERE ip IN (?, ?) AND t > ?');
    $q->execute([...$ipr, $now - 3600]);
    $time = (int) $q->fetchColumn();
    $q->execute([...$ipr, $now - 86400]);
    $doegn = (int) $q->fetchColumn();
    $q = $db->prepare('SELECT COUNT(*) FROM rl WHERE ip IN (?, ?) AND sted = ? AND t > ?');
    $q->execute([...$ipr, $sted, $now - 86400]);
    if ($time >= PR_TIME || $doegn >= PR_DOEGN || (int) $q->fetchColumn() >= PR_STED) {
        $db->exec('ROLLBACK');
        reply(429, ['error' => 'rate']);
    }
    $db->prepare('INSERT INTO rl (ip, sted, t) VALUES (?, ?, ?)')->execute([$ip, $sted, $now]);
    $mig = ejer($enhed, $sted);

    if ($action === 'slet') {
        $q = $db->prepare('DELETE FROM bedom WHERE ejer = ?');
        $q->execute([$mig]);
        $slettet = $q->rowCount() > 0;
        $db->exec('COMMIT');
        reply(200, ['slettet' => $slettet, 'folk' => folk_for($db, $sted)]);
    }

    $q = $db->prepare('INSERT INTO brugt (nonce, t) VALUES (?, ?) ON CONFLICT(nonce) DO NOTHING');
    $q->execute([$d[1], $now]);
    if ($q->rowCount() === 0) {
        $db->exec('ROLLBACK');
        reply(400, ['error' => 'token']);
    }

    $q = $db->prepare('SELECT 1 FROM bedom WHERE ejer = ?');
    $q->execute([$mig]);
    if ($q->fetchColumn() === false) {
        $q = $db->prepare('SELECT COUNT(*), SUM(sted = ?) FROM bedom WHERE oprettet = ?');
        $q->execute([$sted, $dag]);
        [$alle, $her] = array_map('intval', $q->fetch(PDO::FETCH_NUM));
        if ($alle >= NY_ALLE || $her >= NY_STED) {
            $db->exec('ROLLBACK');
            reply(429, ['error' => 'travlt']);
        }
        $spor = substr(hash_hmac('sha256', 'bedom-spor|' . $net . '|' . $sted, secret()), 0, 32);
        $q = $db->prepare('SELECT COUNT(*) FROM spor WHERE nogle = ?');
        $q->execute([$spor]);
        if ((int) $q->fetchColumn() >= NY_NET) {
            $db->exec('ROLLBACK');
            reply(429, ['error' => 'igen']);
        }
        $db->prepare('INSERT INTO spor (nogle, t) VALUES (?, ?)')->execute([$spor, $now]);
    }

    [$b, $o, $s, $kf, $sd] = [$k['bolle'], $k['ost'], $k['smor'], $k['kaffe'], $k['sodt']];
    $tre = [$b, $o, $s];
    $x = 2 * (3 * $b + 2 * $o + $s) - (max($tre) - min($tre));
    $bmo = intdiv(10 * $x + 6, 12) / 10;
    $kit = null;
    if ($kf !== null && $sd !== null) {
        $fem = [$b, $o, $s, $kf, $sd];
        $y = 2 * (3 * $b + 2 * $o + 2 * $sd + $s + $kf) - (max($fem) - min($fem));
        $kit = intdiv(10 * $y + 9, 18) / 10;
    }

    $db->prepare('INSERT INTO bedom (ejer, sted, bolle, ost, smor, kaffe, sodt, pris, bmo, kit, dag, oprettet) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(ejer) DO UPDATE SET bolle = excluded.bolle, ost = excluded.ost, smor = excluded.smor, kaffe = excluded.kaffe, sodt = excluded.sodt, pris = excluded.pris, bmo = excluded.bmo, kit = excluded.kit, dag = excluded.dag')
        ->execute([$mig, $sted, $b, $o, $s, $kf, $sd, $pris, $bmo, $kit, $dag, $dag]);
    $db->exec('COMMIT');
    reply(200, ['bmo' => $bmo, 'kit' => $kit, 'folk' => folk_for($db, $sted)]);
} catch (Throwable $e) {
    reply(500, ['error' => 'server']);
}
