<?php
declare(strict_types=1);

function data_folder(): string
{
    $folder = getenv('BMO_DATA') ?: dirname(__DIR__, 3) . '/data';
    if (!is_dir($folder)) {
        mkdir($folder, 0700, true);
    }
    return $folder;
}

/** @return array<mixed>|null null when the file is missing, empty or broken */
function read_json(string $file): ?array
{
    $content = json_decode((string) @file_get_contents($file), true);
    return is_array($content) ? $content : null;
}

/** @return resource */
function open_file(string $file, string $mode)
{
    return fopen($file, $mode) ?: throw new RuntimeException("cannot open $file");
}
