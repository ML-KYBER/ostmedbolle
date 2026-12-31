<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('html_errors', '0');
error_reporting(E_ALL);

require_once __DIR__ . '/guard.php';
refuse_start(php_refusal(PHP_VERSION_ID, PHP_VERSION));
refuse_start(mode_refusal(getenv('STUDIO_MODE'), PHP_SAPI));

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
require_once __DIR__ . '/webauthn.php';
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/merkle.php';
require_once __DIR__ . '/publish.php';

set_error_handler(static function (int $level, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $level) || $level & (E_DEPRECATED | E_USER_DEPRECATED)) {
        return false;
    }
    throw new ErrorException($message, 0, $level, $file, $line);
});

/** @return array<string, Route> */
function load_routes(): array
{
    $files = glob(__DIR__ . '/actions/*.php') ?: [];
    return array_merge(...array_map(static fn(string $file): array => require $file, $files));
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
    if (is_array($route['needs'])) {
        stepup_require($route['needs']);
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
    error_log(
        sprintf(
            'studio: %s: %s (%s:%d)',
            get_class($error),
            $error->getMessage(),
            basename($error->getFile()),
            $error->getLine(),
        ),
    );
    fail(500, 'server');
}

if (PHP_SAPI === 'cli') {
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
    handle_request();
} catch (Throwable $error) {
    server_error($error);
}
