<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/guard.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/storage.php';

serve(
    ['GET', 'HEAD'],
    function (string $method): ?string {
        header('Cache-Control: no-cache');
        $published = (string) @file_get_contents(data_folder() . '/studio/udgivet.json');
        if ($published === '') {
            return no_content();
        }
        $tag = '"' . substr(hash('sha256', $published), 0, 32) . '"';
        header("ETag: $tag");
        $known = array_map(
            fn(string $sent): string => (string) preg_replace('/^W\//', '', trim($sent)),
            explode(',', server_value('HTTP_IF_NONE_MATCH')),
        );
        if (in_array($tag, $known, true)) {
            return no_content(304);
        }
        return $method === 'HEAD' ? null : $published;
    },
    sendAllow: true,
);
