<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
date_default_timezone_set('Europe/Copenhagen');

require __DIR__ . '/_runs.php';
require __DIR__ . '/_navne.php';

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'];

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
    exit();
}

function secret(): string
{
    static $s = null;
    if ($s !== null) {
        return $s;
    }
    $f = data_dir() . '/secret.key';
    if (!is_file($f) && ($h = @fopen($f, 'x'))) {
        fwrite($h, bin2hex(random_bytes(32)));
        fclose($h);
        chmod($f, 0600);
    }
    $s = trim((string) @file_get_contents($f));
    if (strlen($s) < 32) {
        reply(500, ['error' => 'server']);
    }
    return $s;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'POST') {
    reply(405, ['error' => 'method']);
}
$in = null;
if ($method === 'POST') {
    $origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    $site = (string) ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '');
    $type = (string) ($_SERVER['CONTENT_TYPE'] ?? '');
    if (
        ($origin !== '' &&
            $origin !==
                (($_SERVER['HTTPS'] ?? 'off') !== 'off' && ($_SERVER['HTTPS'] ?? '') !== ''
                    ? 'https://'
                    : 'http://') .
                    ($_SERVER['HTTP_HOST'] ?? '')) ||
        ($site !== '' && $site !== 'same-origin') ||
        stripos($type, 'application/json') !== 0
    ) {
        reply(403, ['error' => 'origin']);
    }
    $in = json_decode((string) file_get_contents('php://input', false, null, 0, 65536), true, 4);
    if (!is_array($in)) {
        reply(400, ['error' => 'input']);
    }
    $game = $in['game'] ?? 'fang';
    if (!is_string($game) || !in_array($game, GAMES, true)) {
        reply(400, ['error' => 'input']);
    }
    $action = $in['action'] ?? '';
    if ($action === 'start') {
        reply(200, run_token($game));
    }
    if ($action === 'plads') {
        places_action($in, $game);
    }
    $ip = substr(hash_hmac('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''), secret()), 0, 16);
    if ($action === 'chunk') {
        reply(200, run_chunk($in, $game, $ip));
    }
    if ($action === 'navne' || $action === 'slip') {
        names_action($action, $in);
    }
    if ($action !== 'submit') {
        reply(400, ['error' => 'input']);
    }
    $name = name_clean($in['name'] ?? null);
    if ($name === null || name_blocked($name)) {
        reply(400, ['error' => 'name']);
    }
    run_open($in, $game);
    $kode = key_clean($in['kode'] ?? null);
    if ($kode === null) {
        reply(400, ['error' => 'kode']);
    }
    $owner = key_hash($kode);
    $names = names_db();
    name_check($names, $name, $owner);
    $runs = runs_db();
    [$nonce, $score] = run_claim($runs, $in, $game);
    if ($score < 1) {
        reply(400, ['error' => 'nul']);
    }
    name_claim($names, $name, $owner, fn() => run_release($runs, $nonce));
}

$h = fopen(data_dir() . '/scores.json', 'c+');
if (!$h) {
    reply(500, ['error' => 'server']);
}
flock($h, $method === 'POST' ? LOCK_EX : LOCK_SH);
$old = (string) stream_get_contents($h);
$db = $old === '' ? [] : json_decode($old, true);
if (!is_array($db)) {
    if ($method === 'POST') {
        run_release($runs, $nonce);
    }
    reply(500, ['error' => 'server']);
}
$db += ['e' => [], 'rl' => []];
$now = time();
$today = date('Y-m-d', $now);

if ($method === 'GET') {
    $game = $_GET['g'] ?? 'fang';
    if (!is_string($game) || !in_array($game, GAMES, true)) {
        reply(400, ['error' => 'input']);
    }
    [$day, $all] = boards($db[$game === 'fang' ? 'e' : 'e_' . $game] ?? [], $today);
    $names = names_db();
    reply(200, ['day' => board_top($names, $day), 'all' => board_top($names, $all)]);
}

$key = $game === 'fang' ? 'e' : 'e_' . $game;
$db[$key] ??= [];
unset($db['used']);

foreach ($db['rl'] as $k => $ts) {
    $ts = array_values(array_filter($ts, fn($t) => $t > $now - 600));
    if ($ts) {
        $db['rl'][$k] = $ts;
    } else {
        unset($db['rl'][$k]);
    }
}
if (count($db['rl'][$ip] ?? []) >= 120) {
    run_release($runs, $nonce);
    reply(429, ['error' => 'rate']);
}

$db = names_expire($names, $db, $now);
$db['rl'][$ip][] = $now;
$db[$key][] = ['n' => $name, 's' => $score, 'd' => $today, 't' => $now];
usort($db[$key], fn($a, $b) => [$b['s'], $a['t']] <=> [$a['s'], $b['t']]);
$keep = [];
foreach ($db[$key] as $i => $r) {
    if ($i < 200 || $r['d'] === $today) {
        $keep[] = $r;
    }
}
$db[$key] = array_slice($keep, 0, 3000);

$new = json_encode($db, JSON_UNESCAPED_UNICODE);
rewind($h);
if (@fwrite($h, $new) !== strlen($new) || !fflush($h)) {
    rewind($h);
    fwrite($h, $old);
    ftruncate($h, strlen($old));
    run_release($runs, $nonce);
    reply(500, ['error' => 'server']);
}
ftruncate($h, strlen($new));
run_clear($runs, $nonce);

[$day, $all] = boards($db[$key], $today);
$fold = name_fold($name);
$rank = null;
foreach ($day as $i => $r) {
    if ($r['f'] === $fold) {
        $rank = $i + 1;
        break;
    }
}
reply(200, [
    'day' => board_top($names, $day),
    'all' => board_top($names, $all),
    'rank' => $rank,
    'score' => $score,
]);
