<?php
declare(strict_types=1);

require __DIR__ . '/_faelles.php';
require __DIR__ . '/_stat.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reply(405, ['error' => 'method']);
}
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 1024) {
    reply(413, ['error' => 'size']);
}
$in = stat_ind(indgang());
if ($in === null) {
    reply(400, ['error' => 'input']);
}
try {
    stat_count($in, $_SERVER);
} catch (Throwable) {
}
http_response_code(204);
