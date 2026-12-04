<?php
declare(strict_types=1);

function side_etag_match(string $list, string $etag): bool
{
    if (trim($list) === '*') {
        return true;
    }
    foreach (explode(',', $list) as $tag) {
        $tag = trim($tag);
        if (str_starts_with($tag, 'W/')) {
            $tag = substr($tag, 2);
        }
        if ($tag === $etag) {
            return true;
        }
    }
    return false;
}

function side_fresh(string $etag, int $mtime): bool
{
    $match = $_SERVER['HTTP_IF_NONE_MATCH'] ?? null;
    if (is_string($match)) {
        return side_etag_match($match, $etag);
    }
    $since = $_SERVER['HTTP_IF_MODIFIED_SINCE'] ?? null;
    if (!is_string($since)) {
        return false;
    }
    $date = DateTimeImmutable::createFromFormat('!D, d M Y H:i:s \G\M\T', $since, new DateTimeZone('UTC'));
    if ($date === false || $date->format('D, d M Y H:i:s \G\M\T') !== $since) {
        return false;
    }
    $time = $date->getTimestamp();
    return $time >= $mtime && $time <= time();
}

function side_finish(): void
{
    if (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
    } elseif (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    } else {
        while (ob_get_level() > 0) {
            ob_end_flush();
        }
        flush();
    }
}

function side(string $dir, string $name): never
{
    ini_set('display_errors', '0');
    ini_set('zlib.output_compression', '0');
    header_remove('X-Powered-By');
    $file = $dir . '/index.html';
    clearstatcache(true, $file);
    $info = @stat($file);
    if ($info === false) {
        http_response_code(404);
        header('Content-Type: text/html; charset=UTF-8');
        @readfile(dirname(__DIR__) . '/404.html');
        exit;
    }
    $size = (int) $info['size'];
    $mtime = (int) $info['mtime'];
    $etag = sprintf('"%x-%x"', $size, $mtime * 1000000);
    $modified = gmdate('D, d M Y H:i:s', $mtime) . ' GMT';
    header('Content-Type: text/html; charset=UTF-8');
    header('Last-Modified: ' . $modified);
    header('ETag: ' . $etag);
    header('Accept-Ranges: bytes');
    header('Cache-Control: no-cache');
    $status = 200;
    if (side_fresh($etag, $mtime)) {
        $status = 304;
        http_response_code(304);
        header_remove('Content-Type');
    } else {
        header('Content-Length: ' . $size);
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
            readfile($file);
        }
    }
    ignore_user_abort(true);
    side_finish();
    if ($status === 200 || $status === 304) {
        try {
            require_once __DIR__ . '/_stat.php';
            stat_count($name, $_SERVER);
        } catch (Throwable) {
        }
    }
    exit;
}
