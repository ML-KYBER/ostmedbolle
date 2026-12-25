<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('html_errors', '0');
error_reporting(E_ALL);
$previousUmask = umask(0077);
register_shutdown_function(static fn() => umask($previousUmask));
date_default_timezone_set('Europe/Copenhagen');

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/crypto.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/logbook.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/limits.php';
require_once __DIR__ . '/pq.php';
require_once __DIR__ . '/routes.php';

set_error_handler(static function (int $level, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $level) || $level & (E_DEPRECATED | E_USER_DEPRECATED)) {
        return false;
    }
    throw new ErrorException($message, 0, $level, $file, $line);
});

function load_failure(string $file, Throwable $error): void
{
    $name = basename(dirname($file)) . '/' . basename($file);
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, 'Springer over ' . $name . ': ' . get_class($error) . "\n");
        return;
    }
    if (!is_test()) {
        throw $error;
    }
    error_log(
        'studio: springer over ' . $name . ': ' . get_class($error) . ': ' . $error->getMessage(),
    );
}

function load_return(string $file): mixed
{
    return (static fn(string $path): mixed => require $path)($file);
}

function load_libraries(): void
{
    foreach (['cbor', 'webauthn', 'data', 'merkle', 'publish'] as $name) {
        $file = __DIR__ . '/' . $name . '.php';
        if (!is_file($file)) {
            continue;
        }
        try {
            require_once $file;
        } catch (Throwable $error) {
            load_failure($file, $error);
        }
    }
}

function route_valid(mixed $name, mixed $route): bool
{
    if (!is_string($name) || !preg_match('/^[a-z-]{2,24}$/D', $name) || !is_array($route)) {
        return false;
    }
    $keys = array_keys($route);
    sort($keys);
    if ($keys !== ['limit', 'method', 'needs', 'run']) {
        return false;
    }
    return in_array($route['method'], ['GET', 'POST'], true) &&
        in_array($route['needs'], [null, 'session', 'stepup'], true) &&
        ($route['limit'] === null || limit_valid($route['limit'])) &&
        is_callable($route['run']);
}

function limit_valid(mixed $limit): bool
{
    if (!is_array($limit) || !array_is_list($limit) || count($limit) !== 3) {
        return false;
    }
    [$name, $requests, $seconds] = $limit;
    return is_string($name) &&
        $name !== '' &&
        is_int($requests) &&
        $requests > 0 &&
        is_int($seconds) &&
        $seconds > 0;
}

/** @return array<string, Route> */
function load_routes(): array
{
    $routes = [];
    $files = glob(__DIR__ . '/actions/*.php') ?: [];
    sort($files, SORT_STRING);
    foreach ($files as $file) {
        if (!preg_match('/^[a-z0-9][a-z0-9-]*\.php$/D', basename($file))) {
            continue;
        }
        try {
            $set = load_return($file);
            if (!is_array($set) || $set === []) {
                throw new UnexpectedValueException('ruter');
            }
            foreach ($set as $name => $route) {
                if (!route_valid($name, $route) || isset($routes[$name])) {
                    throw new UnexpectedValueException('ruter');
                }
            }
        } catch (Throwable $error) {
            load_failure($file, $error);
            continue;
        }
        $routes += $set;
    }
    return $routes;
}

function handle_request(): never
{
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if ($method !== 'GET' && $method !== 'POST') {
        fail(405, 'metode');
    }
    $routes = load_routes();
    $name = param('h');
    if ($name === null || !preg_match('/^[a-z-]{2,24}$/D', $name) || !isset($routes[$name])) {
        fail(404, 'mangler');
    }
    $route = $routes[$name];
    if ($route['method'] !== $method) {
        fail(405, 'metode');
    }
    check_fetch_site();
    if ($method === 'POST') {
        request_body(read_json_body());
    }
    $session = $route['needs'] === null ? null : session_require();
    if ($route['needs'] === 'stepup') {
        stepup_require();
    }
    $key = $session === null ? client_key() : 'session|' . $session['id'];
    if ($route['limit'] !== null) {
        limit($route['limit'][0], $key, $route['limit'][1], $route['limit'][2]);
    }
    if ($session !== null && $method === 'POST' && $name !== 'ud') {
        limit('skriv', $key, SESSION_WRITES, SESSION_WRITES_WINDOW);
    }
    $result = $route['run'](body(), $session);
    if (!is_array($result)) {
        throw new UnexpectedValueException('svar');
    }
    reply(200, ['ok' => true] + $result);
}

function server_error(Throwable $error): never
{
    if (is_test()) {
        error_log(
            'studio: ' .
                get_class($error) .
                ': ' .
                $error->getMessage() .
                ' (' .
                basename($error->getFile()) .
                ':' .
                $error->getLine() .
                ')',
        );
    }
    fail(500, 'server');
}

if (PHP_SAPI === 'cli') {
    load_libraries();
    return;
}

ob_start();
register_shutdown_function(static function (): void {
    $error = error_get_last();
    if (
        $error !== null &&
        $error['type'] & (E_ERROR | E_PARSE | E_CORE_ERROR | E_COMPILE_ERROR | E_USER_ERROR) &&
        !headers_sent()
    ) {
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        echo '{"ok":false,"fejl":"server"}';
    }
});

try {
    load_libraries();
    handle_request();
} catch (Throwable $error) {
    server_error($error);
}
