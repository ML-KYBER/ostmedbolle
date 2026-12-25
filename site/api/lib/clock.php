<?php
declare(strict_types=1);

const HOUR = 3600;
const DAY = 86400;

/** The tests move the clock of their own server, to see what happens later. */
function clock(): int
{
    return time() + (PHP_SAPI === 'cli-server' ? (int) getenv('BMO_FORSKYD') : 0);
}
