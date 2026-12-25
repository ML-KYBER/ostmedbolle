<?php
declare(strict_types=1);

const BODY_LIMIT = 65536;
const BODY_LEVELS = 8;

function reply(int $status, array $body): never
{
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    try {
        $json = json_encode(
            $body,
            JSON_THROW_ON_ERROR |
                JSON_UNESCAPED_UNICODE |
                JSON_UNESCAPED_SLASHES |
                JSON_PRESERVE_ZERO_FRACTION,
        );
    } catch (JsonException) {
        $status = 500;
        $json = '{"ok":false,"fejl":"server"}';
    }
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        header_remove('X-Powered-By');
    }
    echo $json;
    exit();
}

function fail(int $status, string $code, array $extra = []): never
{
    $body = ['ok' => false, 'fejl' => $code];
    $field = $extra['felt'] ?? null;
    if ($status === 422 && (is_string($field) || (is_array($field) && array_is_list($field)))) {
        $body['felt'] = $field;
    }
    if ($status === 429 && is_int($extra['vent'] ?? null)) {
        $body['vent'] = $extra['vent'];
    }
    reply($status, $body);
}

function param(string $name): ?string
{
    $value = $_GET[$name] ?? null;
    return is_string($value) ? $value : null;
}

function body(): array
{
    return request_body();
}

function request_body(?array $set = null): array
{
    static $body = [];
    if ($set !== null) {
        $body = $set;
    }
    return $body;
}

function check_fetch_site(): void
{
    if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? null) !== 'same-origin') {
        fail(403, 'oprindelse');
    }
}

function read_json_body(): array
{
    if (($_SERVER['HTTP_ORIGIN'] ?? null) !== config('origin')) {
        fail(403, 'oprindelse');
    }
    $type = (string) ($_SERVER['CONTENT_TYPE'] ?? ($_SERVER['HTTP_CONTENT_TYPE'] ?? ''));
    if (strtolower(trim(explode(';', $type, 2)[0])) !== 'application/json') {
        fail(415, 'type');
    }
    $length = $_SERVER['CONTENT_LENGTH'] ?? null;
    if (
        is_string($length) &&
        ctype_digit($length) &&
        (strlen($length) > 9 || (int) $length > BODY_LIMIT)
    ) {
        fail(413, 'stor');
    }
    $raw = file_get_contents('php://input', false, null, 0, BODY_LIMIT + 1);
    if ($raw === false) {
        fail(400, 'format');
    }
    if (strlen($raw) > BODY_LIMIT) {
        fail(413, 'stor');
    }
    if (!str_starts_with(ltrim($raw, " \t\n\r"), '{')) {
        fail(400, 'format');
    }
    try {
        $data = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        fail(400, 'format');
    }
    if (!is_array($data) || json_levels($data) > BODY_LEVELS) {
        fail(400, 'format');
    }
    return $data;
}

function json_levels(array $value): int
{
    $deepest = 0;
    foreach ($value as $item) {
        if (is_array($item)) {
            $deepest = max($deepest, json_levels($item));
        }
    }
    return $deepest + 1;
}
