<?php
// Stands in for Apache: headers, redirects and refusals are read from .htaccess, so the tests run
// under the rules that ship.

require __DIR__ . '/files.php';

const TYPES = [
    'css' => 'text/css',
    'glb' => 'model/gltf-binary',
    'html' => 'text/html; charset=utf-8',
    'ico' => 'image/x-icon',
    'jpg' => 'image/jpeg',
    'js' => 'text/javascript',
    'json' => 'application/json',
    'mjs' => 'text/javascript',
    'mp3' => 'audio/mpeg',
    'mp4' => 'video/mp4',
    'pbf' => 'application/x-protobuf',
    'png' => 'image/png',
    'svg' => 'image/svg+xml',
    'txt' => 'text/plain; charset=utf-8',
    'webmanifest' => 'application/manifest+json',
    'webp' => 'image/webp',
    'woff2' => 'font/woff2',
];

/** @return array<string> */
function rules(string $folder): array
{
    $file = "$folder/.htaccess";
    return is_file($file) ? explode("\n", (string) file_get_contents($file)) : [];
}

/** Rules with a RewriteCond are about the host, the method or the scripts: not for here. */
function refused_or_moved(string $root, string $path): bool
{
    $conditional = false;
    foreach (rules($root) as $line) {
        if (str_starts_with($line, 'RewriteCond')) {
            $conditional = true;
        }
        if (!preg_match('/^RewriteRule (\S+) (\S+) \[(.+)\]$/', $line, $rule)) {
            continue;
        }
        [, $pattern, $target, $flags] = $rule;
        $matches = !$conditional && preg_match("~$pattern~i", $path);
        $conditional = false;
        if (!$matches) {
            continue;
        }
        if (str_starts_with($flags, 'F')) {
            http_response_code(403);
            return true;
        }
        if (preg_match('/R=(\d+)/', $flags, $code)) {
            $address = str_replace('https://ostmedbolle.dk', '', $target);
            header(
                'Location: ' . preg_replace("~$pattern~i", $address, $path),
                true,
                (int) $code[1],
            );
            return true;
        }
    }
    return false;
}

function checksums(string $tag, string $html): string
{
    preg_match_all("~<$tag(?![^>]*\\bsrc=)[^>]*>(.*?)</$tag>~is", $html, $inline);
    $sums = array_map(fn($body) => base64_encode(hash('sha256', $body, true)), $inline[1]);
    return implode(' ', array_map(fn($sum) => "'sha256-$sum'", $sums));
}

function send_headers(string $root, string $file): void
{
    $folders = [];
    for ($folder = dirname($file); str_starts_with($folder, $root); $folder = dirname($folder)) {
        array_unshift($folders, $folder);
    }
    $headers = [];
    foreach ($folders as $folder) {
        $applies = true;
        foreach (rules($folder) as $line) {
            if (preg_match('/^<FilesMatch "(.+)">$/', $line, $match)) {
                $applies = (bool) preg_match("~$match[1]~", basename($file));
            } elseif ($line === '</FilesMatch>') {
                $applies = true;
            } elseif (
                $applies &&
                preg_match('/^Header (?:always )?set (\S+) "(.*)"$/', $line, $match)
            ) {
                $headers[$match[1]] = $match[2];
            }
        }
    }
    // There is no https on a laptop.
    unset($headers['Strict-Transport-Security']);
    $policy = str_replace('upgrade-insecure-requests; ', '', $headers['Content-Security-Policy']);
    $html = str_ends_with($file, '.html') ? (string) file_get_contents($file) : '';
    $headers['Content-Security-Policy'] = strtr($policy, [
        'SCRIPT_HASHES' => checksums('script', $html),
        'STYLE_HASHES' => checksums('style', $html),
    ]);
    foreach ($headers as $name => $value) {
        header("$name: $value");
    }
}

function send_file(string $file): void
{
    header(
        'Content-Type: ' .
            (TYPES[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'),
    );
    header('Accept-Ranges: bytes');
    $size = filesize($file);
    $from = 0;
    $to = $size - 1;
    if (preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'] ?? '', $range)) {
        [, $first, $last] = $range;
        if ($first === '') {
            $from = max(0, $size - (int) $last);
        } else {
            [$from, $to] = [(int) $first, $last === '' ? $to : min((int) $last, $to)];
        }
        http_response_code(206);
        header("Content-Range: bytes $from-$to/$size");
    }
    header('Content-Length: ' . ($to - $from + 1));
    $stream = open_stream($file, 'rb');
    fseek($stream, $from);
    stream_copy_to_stream($stream, open_stream('php://output', 'wb'), $to - $from + 1);
}

$root = (string) realpath($_SERVER['DOCUMENT_ROOT']);
$path = ltrim(rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)), '/');
if (refused_or_moved($root, $path)) {
    return true;
}
if (str_ends_with($path, '.php')) {
    return false;
}

$file = realpath("$root/$path");
if ($file && is_dir($file)) {
    if ($path !== '' && !str_ends_with($path, '/')) {
        header("Location: /$path/", true, 301);
        return true;
    }
    $file = realpath("$file/index.html");
}
if (!$file || !str_starts_with($file, "$root/")) {
    http_response_code(404);
    $file = "$root/404.html";
}
send_headers($root, $file);
send_file($file);
return true;
