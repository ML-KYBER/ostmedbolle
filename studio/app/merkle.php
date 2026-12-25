<?php
declare(strict_types=1);

function merkle_leaf_hash(string $leaf): string
{
    return hash('sha256', "\x00" . $leaf, true);
}

function merkle_node_hash(string $left, string $right): string
{
    return hash('sha256', "\x01" . $left . $right, true);
}

function merkle_split(int $count): int
{
    $split = 1;
    while ($split * 2 < $count) {
        $split *= 2;
    }
    return $split;
}

/** @param array<mixed> $hashes */
function merkle_root(array $hashes): string
{
    $hashes = array_values($hashes);
    foreach ($hashes as $hash) {
        if (!is_string($hash) || strlen($hash) !== 32) {
            throw new InvalidArgumentException('hash');
        }
    }
    return merkle_subtree($hashes);
}

/** @param list<string> $hashes */
function merkle_subtree(array $hashes): string
{
    $count = count($hashes);
    if ($count === 0) {
        return hash('sha256', '', true);
    }
    if ($count === 1) {
        return $hashes[0];
    }
    $split = merkle_split($count);
    return merkle_node_hash(
        merkle_subtree(array_slice($hashes, 0, $split)),
        merkle_subtree(array_slice($hashes, $split)),
    );
}
