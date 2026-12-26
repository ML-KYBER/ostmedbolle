<?php
declare(strict_types=1);

require __DIR__ . '/../files.php';

const TYPES = [
    'html' => 'text/html; charset=utf-8',
    'js' => 'text/javascript',
    'mjs' => 'text/javascript',
    'css' => 'text/css',
    'json' => 'application/json',
    'svg' => 'image/svg+xml',
    'png' => 'image/png',
    'jpg' => 'image/jpeg',
    'webp' => 'image/webp',
    'woff2' => 'font/woff2',
    'webmanifest' => 'application/manifest+json',
    'txt' => 'text/plain; charset=utf-8',
    'pmtiles' => 'application/octet-stream',
    'ico' => 'image/x-icon',
    'wasm' => 'application/wasm',
];

/** @return Row */
function read_htaccess(string $root): array
{
    $config = ['headers' => [], 'unset' => [], 'rules' => [], 'errors' => []];
    $conditions = [];
    $lines = @file($root . '/.htaccess', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
    foreach ($lines as $line) {
        $line = trim($line);
        if (preg_match('/^Header always set (\S+) "(.*)"$/', $line, $m)) {
            $config['headers'][$m[1]] =
                $m[1] === 'Content-Security-Policy'
                    ? str_replace('upgrade-insecure-requests; ', '', $m[2])
                    : $m[2];
        } elseif (preg_match('/^Header always unset (\S+)$/', $line, $m)) {
            $config['unset'][] = $m[1];
        } elseif (preg_match('/^ErrorDocument (\d+) "(.*)"$/', $line, $m)) {
            $config['errors'][(int) $m[1]] = $m[2];
        } elseif (
            preg_match('/^RewriteCond\s+%\{(\w+)\}\s+(\S+)(?:\s+\[([^\]]*)\])?$/', $line, $m)
        ) {
            $conditions[] = [
                'variable' => $m[1],
                'pattern' => $m[2],
                'flags' => explode(',', $m[3] ?? ''),
            ];
        } elseif (preg_match('/^RewriteRule\s+(\S+)\s+(\S+)(?:\s+\[([^\]]*)\])?$/', $line, $m)) {
            $config['rules'][] = [
                'conditions' => $conditions,
                'target' => $m[2],
                'flags' => explode(',', $m[3] ?? ''),
            ];
            $conditions = [];
        }
    }
    return $config;
}

/**
 * @param array{variable: string, pattern: string, flags: list<string>} $condition
 * @param array<string, string> $variables
 */
function condition_holds(array $condition, array $variables): bool
{
    $pattern = $condition['pattern'];
    $negated = $pattern[0] === '!';
    if ($negated) {
        $pattern = substr($pattern, 1);
    }
    $modifier = in_array('NC', $condition['flags'], true) ? 'i' : '';
    $matched =
        preg_match(
            '#' . str_replace('#', '\#', $pattern) . '#' . $modifier,
            $variables[$condition['variable']] ?? '',
        ) === 1;
    return $matched !== $negated;
}

/**
 * @param Row $config
 * @param array<string, string> $variables
 * @return array{int, string|null}|null the status, and where to when it is moved
 */
function verdict(array $config, array $variables): ?array
{
    foreach ($config['rules'] as $rule) {
        foreach ($rule['conditions'] as $condition) {
            if (!condition_holds($condition, $variables)) {
                continue 2;
            }
        }
        foreach ($rule['flags'] as $flag) {
            if ($flag === 'F') {
                return [403, null];
            }
            if (preg_match('/^R=(\d+)$/', $flag, $m)) {
                return [(int) $m[1], $rule['target']];
            }
        }
    }
    return null;
}

/** @param Row $config */
function send_policy(array $config): void
{
    foreach ($config['unset'] as $name) {
        header_remove($name);
    }
    foreach ($config['headers'] as $name => $value) {
        header($name . ': ' . $value);
    }
}

/**
 * @param Row $config
 * @param list<string> $extra more header lines
 */
function finish(array $config, int $status, string $body, bool $head, array $extra = []): bool
{
    http_response_code($status);
    header_register_callback(static fn() => send_policy($config));
    foreach ($extra as $line) {
        header($line);
    }
    if ($body !== '') {
        header('Content-Type: text/html; charset=utf-8');
        header('Content-Length: ' . strlen($body));
    }
    if (!$head) {
        echo $body;
    }
    return true;
}

/** @param Row $config */
function serve_file(array $config, string $file, bool $head): bool
{
    $type = TYPES[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? 'application/octet-stream';
    $size = (int) filesize($file);
    $start = 0;
    $end = $size - 1;
    $status = 200;
    $extra = ['Content-Type: ' . $type, 'Accept-Ranges: bytes'];
    if (
        isset($_SERVER['HTTP_RANGE']) &&
        preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'], $m) &&
        ($m[1] !== '' || $m[2] !== '')
    ) {
        $start = $m[1] === '' ? max(0, $size - (int) $m[2]) : (int) $m[1];
        $end = $m[1] !== '' && $m[2] !== '' ? min((int) $m[2], $size - 1) : $size - 1;
        if ($start > $end || $start >= $size) {
            return finish($config, 416, '', $head, ['Content-Range: bytes */' . $size]);
        }
        $status = 206;
        $extra[] = "Content-Range: bytes $start-$end/$size";
    }
    $extra[] = 'Content-Length: ' . ($end - $start + 1);
    http_response_code($status);
    header_register_callback(static fn() => send_policy($config));
    foreach ($extra as $line) {
        header($line);
    }
    if (!$head && $size > 0) {
        $handle = open_stream($file, 'rb');
        fseek($handle, $start);
        stream_copy_to_stream($handle, open_stream('php://output', 'wb'), $end - $start + 1);
        fclose($handle);
    }
    return true;
}

$root = (string) realpath((string) $_SERVER['DOCUMENT_ROOT']);
$config = read_htaccess($root);
$method = $_SERVER['REQUEST_METHOD'];
$uri = (string) $_SERVER['REQUEST_URI'];
$path = rawurldecode((string) parse_url($uri, PHP_URL_PATH));
$head = $method === 'HEAD';

$variables = [
    'REQUEST_METHOD' => $method,
    'REQUEST_URI' => $path,
    'THE_REQUEST' => $method . ' ' . $uri . ' ' . $_SERVER['SERVER_PROTOCOL'],
    'HTTPS' => 'on',
];

$decision = verdict($config, $variables);
if ($decision !== null) {
    [$status, $target] = $decision;
    if ($status >= 300 && $status < 400 && $target !== null) {
        return finish($config, $status, '', $head, ['Location: ' . $target]);
    }
    return finish($config, $status, $config['errors'][$status] ?? '', $head);
}

if ($path === '/api.php') {
    $api = $root . '/api.php';
    if (!is_file($api)) {
        return finish($config, 404, $config['errors'][404] ?? '', $head);
    }
    header_register_callback(static fn() => send_policy($config));
    chdir($root);
    $_SERVER['SCRIPT_FILENAME'] = $api;
    $_SERVER['SCRIPT_NAME'] = '/api.php';
    require $api;
    return true;
}

if ($path === '/') {
    $path = '/index.html';
}

$file = false;
if (preg_match('#^/assets/map/tiles/([A-Za-z0-9._-]+)$#', $path, $m)) {
    $tiles = realpath(__DIR__ . '/../../../site/kort/tiles');
    $file = $tiles !== false ? realpath($tiles . '/' . $m[1]) : false;
    if ($file !== false && !str_starts_with($file, $tiles . '/')) {
        $file = false;
    }
} else {
    $file = realpath($root . $path);
    if ($file !== false && !str_starts_with($file, $root . '/')) {
        $file = false;
    }
}

if ($file === false || !is_file($file)) {
    return finish($config, 404, $config['errors'][404] ?? '', $head);
}

return serve_file($config, $file, $head);
