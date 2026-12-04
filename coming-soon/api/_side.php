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
    $time = strtotime($since);
    return $time !== false && $time >= $mtime && $time <= time();
}

function side_range(string $etag, string $modified, int $size): ?array
{
    $range = $_SERVER['HTTP_RANGE'] ?? null;
    if (!is_string($range) || !preg_match('/^bytes=(\d*)-(\d*)$/D', trim($range), $m) || ($m[1] === '' && $m[2] === '')) {
        return null;
    }
    $if = $_SERVER['HTTP_IF_RANGE'] ?? null;
    if (is_string($if) && trim($if) !== $etag && trim($if) !== $modified) {
        return null;
    }
    if ($m[1] === '') {
        $tail = (int) $m[2];
        return $tail === 0 ? [] : [max(0, $size - $tail), $size - 1];
    }
    $start = (int) $m[1];
    if ($m[2] !== '' && (int) $m[2] < $start) {
        return null;
    }
    if ($start >= $size) {
        return [];
    }
    return [$start, $m[2] === '' ? $size - 1 : min((int) $m[2], $size - 1)];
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
    $head = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD';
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
    } elseif (($part = side_range($etag, $modified, $size)) === []) {
        $status = 416;
        http_response_code(416);
        header('Content-Range: bytes */' . $size);
    } elseif ($part !== null) {
        $status = 206;
        [$start, $end] = $part;
        http_response_code(206);
        header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
        header('Content-Length: ' . ($end - $start + 1));
        if (!$head && ($handle = fopen($file, 'rb')) !== false) {
            fseek($handle, $start);
            echo stream_get_contents($handle, $end - $start + 1);
            fclose($handle);
        }
    } else {
        header('Content-Length: ' . $size);
        if (!$head) {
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
