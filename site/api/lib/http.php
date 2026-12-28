<?php
declare(strict_types=1);

require_once __DIR__ . '/expiry.php';

ini_set('display_errors', '0');

const REQUEST_BYTES = 4096;
const REQUEST_DEPTH = 4;

final class Refusal extends Exception
{
    public function __construct(public readonly int $status, public readonly string $error)
    {
        parent::__construct($error);
    }
}

function refuse(int $status, string $error): never
{
    throw new Refusal($status, $error);
}

/** One line for whoever keeps the site running, with nothing in it about the visitor. */
function log_failure(Throwable $error): void
{
    $place = basename($error->getFile()) . ':' . $error->getLine();
    error_log('ostmedbolle: ' . $error::class . " in $place: " . $error->getMessage());
}

function server_value(string $name): string
{
    return (string) ($_SERVER[$name] ?? '');
}

/**
 * @param list<string> $methods
 * @param callable(string): (array<string, mixed>|string|null) $work gets the method; null is an answer without a body
 * @param string|null $failure the code for an unexpected failure; null is a bare 500
 */
function serve(
    array $methods,
    callable $work,
    bool $sendAllow = false,
    ?string $failure = 'server',
): void {
    date_default_timezone_set('Europe/Copenhagen');
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    try {
        $method = server_value('REQUEST_METHOD');
        if (!in_array($method, $methods, true)) {
            if ($sendAllow) {
                header('Allow: ' . implode(', ', $methods));
            }
            refuse(405, 'method');
        }
        $answer = $work($method);
        echo is_array($answer) ? json_text($answer) : $answer;
    } catch (Refusal $refusal) {
        http_response_code($refusal->status);
        echo json_text(['error' => $refusal->error]);
    } catch (Throwable $error) {
        log_failure($error);
        http_response_code(500);
        echo $failure === null ? '' : json_text(['error' => $failure]);
    }
    delete_expired();
}

/** @param array<string, mixed> $body */
function json_text(array $body): string
{
    return (string) json_encode($body, JSON_UNESCAPED_UNICODE);
}

function no_content(int $status = 204): null
{
    http_response_code($status);
    return null;
}

function refuse_larger_than(int $bytes): void
{
    if ((int) server_value('CONTENT_LENGTH') > $bytes) {
        refuse(413, 'size');
    }
}

/**
 * @param int<1, max> $bytes
 * @return array<mixed>
 */
function read_request(int $bytes = REQUEST_BYTES): array
{
    if (!sent_by_own_page()) {
        refuse(403, 'origin');
    }
    $body = (string) file_get_contents('php://input', false, null, 0, $bytes);
    $request = json_decode($body, true, REQUEST_DEPTH);
    return is_array($request) ? $request : refuse(400, 'input');
}

function sent_by_own_page(): bool
{
    return in_array(server_value('HTTP_ORIGIN'), ['', own_origin()], true) &&
        in_array(server_value('HTTP_SEC_FETCH_SITE'), ['', 'same-origin'], true) &&
        stripos(server_value('CONTENT_TYPE'), 'application/json') === 0;
}

function own_origin(): string
{
    $secure = !in_array(server_value('HTTPS'), ['', 'off'], true);
    return ($secure ? 'https://' : 'http://') . server_value('HTTP_HOST');
}
