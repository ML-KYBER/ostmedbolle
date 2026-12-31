<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/guard.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/statistics.php';

serve(
    ['POST'],
    function (): null {
        refuse_larger_than(1024);
        $view = page_view(read_request()) ?? refuse(400, 'input');
        try {
            count_page_view($view);
        } catch (Throwable $error) {
            // The page asks for nothing in return, so a failure stays here.
            log_failure($error);
        }
        return no_content();
    },
    sendAllow: true,
);
