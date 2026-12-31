<?php
declare(strict_types=1);

const BODY_LIMIT = 65536;
const BODY_LEVELS = 8;

/** 4.0 stays 4.0, so a value reads back as the type it was. */
function json_exact(mixed $value, int $more = 0): string
{
    return json_encode(
        $value,
        JSON_THROW_ON_ERROR |
            JSON_UNESCAPED_UNICODE |
            JSON_UNESCAPED_SLASHES |
            JSON_PRESERVE_ZERO_FRACTION |
            $more,
    );
}

/** @param array<string, mixed> $body */
function reply(int $status, array $body): never
{
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    try {
        $json = json_exact($body);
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

/** @param array<string, mixed> $extra */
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
    if ($status === 403 && is_string($extra['handling'] ?? null)) {
        $body['handling'] = $extra['handling'];
    }
    reply($status, $body);
}

function invalid_field(string $field): never
{
    fail(422, 'ugyldig', ['felt' => $field]);
}

function param(string $name): ?string
{
    $value = $_GET[$name] ?? null;
    return is_string($value) ? $value : null;
}

/** @return array<string, mixed> */
function body(): array
{
    return request_body();
}

/**
 * @param array<string, mixed>|null $set
 * @return array<string, mixed>
 */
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

/** @return array<string, mixed> */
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

/** @param array<mixed> $value */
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

function param_int(string $name, int $fallback, int $min, int $max, int $digits = 9): int
{
    $text = param($name);
    if ($text === null) {
        return $fallback;
    }
    $isNumber = preg_match('/^[0-9]{1,' . $digits . '}$/D', $text) === 1;
    if (!$isNumber || (int) $text < $min || (int) $text > $max) {
        invalid_field($name);
    }
    return (int) $text;
}

function body_bytes(mixed $value, string $field, int $min, int $max): string
{
    if (
        !is_string($value) ||
        strlen($value) > intdiv($max * 4 + 2, 3) ||
        preg_match('/^[A-Za-z0-9_-]+$/D', $value) !== 1
    ) {
        invalid_field($field);
    }
    try {
        $bytes = b64u_decode($value);
    } catch (InvalidArgumentException) {
        invalid_field($field);
    }
    if (strlen($bytes) < $min || strlen($bytes) > $max) {
        invalid_field($field);
    }
    return $bytes;
}
