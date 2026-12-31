<?php
declare(strict_types=1);

/** Test mode takes both the word and PHP's built-in server, so neither alone opens it. */
function is_test_mode(): bool
{
    return PHP_SAPI === 'cli-server' && getenv('BMO_MODE') === 'test';
}

function mode_fits_server(): bool
{
    if (PHP_SAPI === 'cli-server') {
        return is_test_mode();
    }
    return in_array((string) getenv('BMO_MODE'), ['', 'production'], true);
}
