<?php
declare(strict_types=1);

const MONTHS = [
    'jan.',
    'feb.',
    'mar.',
    'apr.',
    'maj',
    'jun.',
    'jul.',
    'aug.',
    'sep.',
    'okt.',
    'nov.',
    'dec.',
];

function short_date(int $day, int $month): string
{
    return $day . '. ' . MONTHS[$month - 1];
}
