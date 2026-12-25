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

function tegn(string $rum, string $p): string
{
    return hash_hmac('sha256', $rum . '|' . $p, secret());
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
    return substr(
        hash_hmac('sha256', $net, hash_hmac('sha256', 'bedom-ip|' . $dag, secret(), true)),
        0,
        32,
    );
}

function indgang(): array
{
    $origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    $site = (string) ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '');
    $type = (string) ($_SERVER['CONTENT_TYPE'] ?? '');
    $self =
        (($_SERVER['HTTPS'] ?? 'off') !== 'off' && ($_SERVER['HTTPS'] ?? '') !== ''
            ? 'https://'
            : 'http://') .
        ($_SERVER['HTTP_HOST'] ?? '');
    if (
        ($origin !== '' && $origin !== $self) ||
        ($site !== '' && $site !== 'same-origin') ||
        stripos($type, 'application/json') !== 0
    ) {
        reply(403, ['error' => 'origin']);
    }
    $in = json_decode((string) file_get_contents('php://input', false, null, 0, 4096), true, 4);
    if (!is_array($in)) {
        reply(400, ['error' => 'input']);
    }
    return $in;
}

function opgave(string $rum, int $now): never
{
    $p = 'v1.' . bin2hex(random_bytes(8)) . '.' . $now . '.' . BITS;
    reply(200, ['c' => $p . '.' . tegn($rum, $p), 'bits' => BITS]);
}

function bevis(string $rum, array $in, int $now): string
{
    $c = $in['c'] ?? '';
    $n = $in['n'] ?? null;
    $d = explode('.', is_string($c) ? $c : '');
    if (
        count($d) !== 5 ||
        $d[0] !== 'v1' ||
        $d[3] !== (string) BITS ||
        !hash_equals(tegn($rum, implode('.', array_slice($d, 0, 4))), $d[4])
    ) {
        reply(400, ['error' => 'token']);
    }
    $alder = $now - (int) $d[2];
    if ($alder < MIN_TID) {
        reply(400, ['error' => 'tid']);
    }
    if ($alder > MAX_TID) {
        reply(400, ['error' => 'token']);
    }
    if (
        !is_int($n) ||
        $n < 0 ||
        $n > 4294967295 ||
        nuller(hash('sha256', $c . ':' . $n, true)) < BITS
    ) {
        reply(400, ['error' => 'arbejde']);
    }
    return $d[1];
}
