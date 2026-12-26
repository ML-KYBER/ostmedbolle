<?php
// Runs the shared examples through the server's copy of the name rules.
declare(strict_types=1);

require __DIR__ . '/../../../site/api/lib/name-rules.php';

$examples = json_decode(
    (string) file_get_contents(__DIR__ . '/../../fixtures/name-rules.json'),
    true,
);
echo json_encode(
    [
        'fold' => array_map(fn(array $example) => name_fold($example[0]), $examples['fold']),
        'valid' => array_map(
            fn(array $example) => name_clean($example[0]) !== null,
            $examples['valid'],
        ),
    ],
    JSON_THROW_ON_ERROR,
);
