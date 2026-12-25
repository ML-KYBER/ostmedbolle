<?php
declare(strict_types=1);

require_once __DIR__ . '/dates.php';

/** @return Row a line of the security page: true is good, false is wrong, null is not known */
function security_row(string $id, ?bool $ok, string $stat): array
{
    return ['id' => $id, 'ok' => $ok, 'stat' => $stat];
}

function security_count(int $n, string $one, string $many): string
{
    return number_format($n, 0, ',', '.') . ' ' . ($n === 1 ? $one : $many);
}

function security_day(int $time): string
{
    $text = short_date((int) date('j', $time), (int) date('n', $time));
    return date('Y', $time) === date('Y', now()) ? $text : $text . ' ' . date('Y', $time);
}

function security_when(int $time): string
{
    $days = intdiv(max(0, now() - $time), 86400);
    if ($days === 0) {
        return 'i dag ' . date('H.i', $time);
    }
    return $days === 1 ? 'i går ' . date('H.i', $time) : 'for ' . $days . ' dage siden';
}
