<?php
declare(strict_types=1);

require __DIR__ . '/_faelles.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    reply(405, ['error' => 'method']);
}

header('Cache-Control: no-cache');
$text = @file_get_contents(data_dir() . '/studio/udgivet.json');
if (!is_string($text) || $text === '') {
    http_response_code(204);
    exit;
}

$tag = '"' . substr(hash('sha256', $text), 0, 32) . '"';
header('ETag: ' . $tag);
$sent = array_map(static fn (string $t): string => preg_replace('/^W\//', '', trim($t)), explode(',', (string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')));
if (in_array($tag, $sent, true)) {
    http_response_code(304);
    exit;
}
header('Content-Length: ' . strlen($text));
if ($method === 'HEAD') {
    exit;
}
echo $text;
