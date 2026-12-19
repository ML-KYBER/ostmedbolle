<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
date_default_timezone_set('Europe/Copenhagen');

require __DIR__ . '/_runs.php';

const BLOCK = ['FUK', 'FCK', 'FUC', 'SEX', 'ASS', 'NAZ', 'KKK', 'FAG', 'DIK', 'CUM', 'PIK', 'LUD', 'HOR', 'RØV', 'KUK', 'NIG', 'NGR', 'TIT', 'XXX'];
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
    exit;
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

function boards(array $entries, string $today): array
{
    usort($entries, fn($a, $b) => [$b['s'], $a['t']] <=> [$a['s'], $b['t']]);
    $day = [];
    $all = [];
    foreach ($entries as $r) {
        $all[$r['n']] ??= ['n' => $r['n'], 's' => $r['s']];
        if ($r['d'] === $today) {
            $day[$r['n']] ??= ['n' => $r['n'], 's' => $r['s']];
        }
    }
    return [array_values($day), array_values($all)];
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
    if (($origin !== '' && $origin !== ((($_SERVER['HTTPS'] ?? 'off') !== 'off' && ($_SERVER['HTTPS'] ?? '') !== '') ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '')) || ($site !== '' && $site !== 'same-origin') || stripos($type, 'application/json') !== 0) {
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
    $ip = substr(hash_hmac('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''), secret()), 0, 16);
    if ($action === 'chunk') {
        reply(200, run_chunk($in, $game, $ip));
    }
    if ($action !== 'submit') {
        reply(400, ['error' => 'input']);
    }
    $name = $in['name'] ?? '';
    $name = is_string($name) ? mb_strtoupper(trim($name), 'UTF-8') : '';
    if (!preg_match('/^[A-ZÆØÅ]{3}$/u', $name) || in_array($name, BLOCK, true)) {
        reply(400, ['error' => 'name']);
    }
    $runs = runs_db();
    [$nonce, $score] = run_claim($runs, $in, $game);
    if ($score < 1) {
        reply(400, ['error' => 'nul']);
    }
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
    reply(200, ['day' => array_slice($day, 0, 10), 'all' => array_slice($all, 0, 10)]);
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
$rank = null;
foreach ($day as $i => $r) {
    if ($r['n'] === $name) {
        $rank = $i + 1;
        break;
    }
}
reply(200, ['day' => array_slice($day, 0, 10), 'all' => array_slice($all, 0, 10), 'rank' => $rank, 'score' => $score]);
