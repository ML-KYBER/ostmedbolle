<?php
declare(strict_types=1);

// Every endpoint requires this first, so an older PHP has to be able to read it.
refuse_old_php(PHP_VERSION_ID, PHP_VERSION);

require_once __DIR__ . '/mode.php';
refuse_unknown_mode();

function refuse_old_php(int $id, string $version): void
{
    if ($id < 80500) {
        error_log("ostmedbolle: PHP $version found, 8.5 or newer is needed");
        http_response_code(500);
        exit();
    }
}

function refuse_unknown_mode(): void
{
    if (!mode_fits_server()) {
        $mode = getenv('BMO_MODE');
        error_log("ostmedbolle: BMO_MODE \"$mode\" does not fit the " . PHP_SAPI . ' server');
        http_response_code(500);
        exit();
    }
}
