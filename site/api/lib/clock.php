<?php
declare(strict_types=1);

require_once __DIR__ . '/mode.php';

const HOUR = 3600;
const DAY = 86400;

/** The tests move the clock of their own server, to see what happens later. */
function clock(): int
{
    return time() + (is_test_mode() ? (int) getenv('BMO_FORSKYD') : 0);
}
