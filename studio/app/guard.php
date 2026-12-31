<?php
declare(strict_types=1);

// Only syntax that PHP 7.4 can parse, so that an old PHP can still say that it is too old.

/** @param string|false $mode what STUDIO_MODE holds, false when it is not set */
function mode_refusal($mode, string $sapi): ?string
{
    if ($mode !== false && $mode !== 'production' && $mode !== 'test') {
        return 'STUDIO_MODE must be production or test';
    }
    if ($sapi === 'cli-server' && $mode !== 'test') {
        return 'the built-in server of PHP only runs with STUDIO_MODE=test';
    }
    if ($sapi !== 'cli-server' && $sapi !== 'cli' && $mode === 'test') {
        return 'STUDIO_MODE=test is only for the built-in server of PHP';
    }
    return null;
}

function refuse_start(?string $reason): void
{
    if ($reason === null) {
        return;
    }
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, 'studio: ' . $reason . "\n");
        exit(1);
    }
    error_log('studio: ' . $reason);
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo '{"ok":false,"fejl":"server"}';
    exit();
}
