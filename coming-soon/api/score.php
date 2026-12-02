<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
date_default_timezone_set('Europe/Copenhagen');

const BLOCK = ['FUK', 'FCK', 'FUC', 'SEX', 'ASS', 'NAZ', 'KKK', 'FAG', 'DIK', 'CUM', 'PIK', 'LUD', 'HOR', 'RØV', 'KUK', 'NIG', 'NGR', 'TIT', 'XXX'];
const GAMES = ['fang' => [8, 30], 'slange' => [6, 30], 'ost' => [7, 20], 'vende' => [40, 200], 'brud' => [60, 300]];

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

function signed(string $p, string $game): string
{
    return hash_hmac('sha256', $game === 'fang' ? $p : $p . '.' . $game, secret());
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
    $in = json_decode((string) file_get_contents('php://input', false, null, 0, 4096), true, 4);
    if (!is_array($in)) {
        reply(400, ['error' => 'input']);
    }
    $game = $in['game'] ?? 'fang';
    if (!is_string($game) || !isset(GAMES[$game])) {
        reply(400, ['error' => 'input']);
    }
    if (($in['action'] ?? '') === 'start') {
        $p = bin2hex(random_bytes(8)) . '.' . time();
        reply(200, ['token' => $p . '.' . signed($p, $game)]);
    }
}

$h = fopen(data_dir() . '/scores.json', 'c+');
if (!$h) {
    reply(500, ['error' => 'server']);
}
flock($h, $method === 'POST' ? LOCK_EX : LOCK_SH);
$db = json_decode((string) stream_get_contents($h), true);
$db = (is_array($db) ? $db : []) + ['e' => [], 'used' => [], 'rl' => []];
$now = time();
$today = date('Y-m-d', $now);

if ($method === 'GET') {
    $game = $_GET['g'] ?? 'fang';
    if (!is_string($game) || !isset(GAMES[$game])) {
        reply(400, ['error' => 'input']);
    }
    [$day, $all] = boards($db[$game === 'fang' ? 'e' : 'e_' . $game] ?? [], $today);
    reply(200, ['day' => array_slice($day, 0, 10), 'all' => array_slice($all, 0, 10)]);
}

$key = $game === 'fang' ? 'e' : 'e_' . $game;
$db[$key] ??= [];

if (($in['action'] ?? '') !== 'submit') {
    reply(400, ['error' => 'input']);
}

$ip = substr(hash_hmac('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''), secret()), 0, 16);
foreach ($db['rl'] as $k => $ts) {
    $ts = array_values(array_filter($ts, fn($t) => $t > $now - 600));
    if ($ts) {
        $db['rl'][$k] = $ts;
    } else {
        unset($db['rl'][$k]);
    }
}
if (count($db['rl'][$ip] ?? []) >= 120) {
    reply(429, ['error' => 'rate']);
}

$token = $in['token'] ?? '';
$parts = explode('.', is_string($token) ? $token : '');
if (count($parts) !== 3 || !hash_equals(signed($parts[0] . '.' . $parts[1], $game), $parts[2])) {
    reply(400, ['error' => 'token']);
}
$elapsed = $now - (int) $parts[1];
if ($elapsed < 0 || $elapsed > 3600) {
    reply(400, ['error' => 'token']);
}
foreach ($db['used'] as $k => $t) {
    if ($t < $now - 7200) {
        unset($db['used'][$k]);
    }
}
if (isset($db['used'][$parts[0]])) {
    reply(400, ['error' => 'token']);
}

$name = $in['name'] ?? '';
$name = is_string($name) ? mb_strtoupper(trim($name), 'UTF-8') : '';
if (!preg_match('/^[A-ZÆØÅ]{3}$/u', $name) || in_array($name, BLOCK, true)) {
    reply(400, ['error' => 'name']);
}
$score = $in['score'] ?? null;
[$rate, $slack] = GAMES[$game];
if (!is_int($score) || $score < 1 || $score > $rate * max(1, $elapsed) + $slack) {
    reply(400, ['error' => 'score']);
}

$db['used'][$parts[0]] = $now;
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

ftruncate($h, 0);
rewind($h);
fwrite($h, json_encode($db, JSON_UNESCAPED_UNICODE));
fflush($h);

[$day, $all] = boards($db[$key], $today);
$rank = null;
foreach ($day as $i => $r) {
    if ($r['n'] === $name) {
        $rank = $i + 1;
        break;
    }
}
reply(200, ['day' => array_slice($day, 0, 10), 'all' => array_slice($all, 0, 10), 'rank' => $rank]);
