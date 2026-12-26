<?php
declare(strict_types=1);

/** @return list<Row> what each file in the folder offers, with the closures told by name only */
function offered(string $folder): array
{
    $offers = [];
    foreach (glob((string) getenv('STUDIO_APP') . $folder . '/*.php') ?: [] as $file) {
        $set = (static fn(): mixed => require $file)();
        foreach ($set as $name => $offer) {
            $offers[] = [
                'fil' => basename($file),
                'navn' => $name,
                'felter' => ['run' => is_callable($offer['run'] ?? null)] + $offer,
            ];
        }
    }
    return $offers;
}

return [
    'handlinger' => static fn(array $in): array => [
        'handlinger' => offered('/actions'),
        'kommandoer' => offered('/cli'),
    ],
];
