<?php
declare(strict_types=1);

const SCORE_FIELDS = ['bolle', 'smor', 'ost', 'kaffe', 'sodt'];

function round1(float $value): float
{
    return floor($value * 10 + 0.5) / 10;
}

/** @param Row $visit */
function score_bmo(array $visit): float
{
    $cheese = (float) $visit['ost'];
    $bun = (float) $visit['bolle'];
    $butter = (float) $visit['smor'];
    $spread = max($cheese, $bun, $butter) - min($cheese, $bun, $butter);
    return round1(($cheese * 2 + $bun * 3 + $butter) / 6 - $spread / 12);
}

/** @param Row $visit */
function score_kit(array $visit): float
{
    $all = array_map(static fn(string $field): float => (float) $visit[$field], SCORE_FIELDS);
    $spread = max($all) - min($all);
    return round1(
        ((float) $visit['sodt'] * 2 +
            (float) $visit['kaffe'] +
            (float) $visit['ost'] * 2 +
            (float) $visit['bolle'] * 3 +
            (float) $visit['smor']) /
            9 -
            $spread / 18,
    );
}
