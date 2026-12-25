<?php
declare(strict_types=1);

/** @return resource */
function open_stream(string $path, string $mode)
{
    return fopen($path, $mode) ?: throw new RuntimeException($path);
}
