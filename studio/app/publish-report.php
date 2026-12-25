<?php
declare(strict_types=1);

require_once __DIR__ . '/publish-check.php';

const PUBLISH_REFUSALS = [
    'noegle' => 'Filen er signeret med en anden nøgle end holdets. Den er afvist.',
    'ed' => 'Ed25519-signaturen passer ikke. Filen er afvist.',
    'ml' => 'ML-DSA-87-signaturen passer ikke. Filen er afvist.',
    'pq' => 'ML-DSA-87 kunne ikke tjekkes, fordi Node ikke kunne køres. Filen er ikke godkendt.',
    'rod' => 'Roden passer ikke med listen af hashes. Filen er afvist.',
];

/** @return array{list<string>, bool} what to print, and whether all is well */
function publish_report(): array
{
    $status = publish_status();
    if (!$status['fil']) {
        return $status['db'] === 0
            ? [['Der er ingen udgivelse endnu.'], true]
            : [['Filen mangler, men databasen har udgivelse ' . $status['db'] . '.'], false];
    }
    $check = $status['tjek'];
    if ($check === null) {
        return [['Holdet har ingen nøgle, så filen kan ikke tjekkes.'], false];
    }
    $file = $check['fil'];
    if ($file === null) {
        return [['Filen har ikke den rigtige form. Den er afvist.'], false];
    }
    $count = count($file['blade']);
    $lines = [
        "Udgivelse {$file['nr']} fra {$file['tid']}, nøgle {$file['noegle']}, $count steder.",
    ];
    if ($check['fejl'] !== null) {
        return [[...$lines, PUBLISH_REFUSALS[$check['fejl']]], false];
    }
    $lines[] = 'Ed25519: passer.';
    $lines[] = 'ML-DSA-87: passer.';
    $lines[] = 'Roden passer med listen af hashes.';
    $lines[] = count($check['blade']) . " af $count steder passer med deres hash.";
    $faults = publish_faults($file['nr'], $check['faldet'], $status);
    $lines = [...$lines, ...$faults];
    $lines[] = $faults === [] ? 'Alt passer.' : 'Filen er ikke i orden.';
    return [$lines, $faults === []];
}

/**
 * @param list<int> $dropped places that do not fit their hash
 * @param array{db: int, aeldre: bool, rod_db: bool, hoved: int|null, ...} $status
 * @return list<string>
 */
function publish_faults(int $nr, array $dropped, array $status): array
{
    $faults = [];
    foreach ($dropped as $index) {
        $faults[] = 'Sted nr. ' . ($index + 1) . ' passer ikke med sin hash og er taget fra.';
    }
    if ($status['aeldre']) {
        $faults[] = "Filen er udgivelse $nr, men databasens seneste er {$status['db']}. En ældre fil er lagt tilbage.";
    } elseif ($nr > $status['db']) {
        $faults[] = "Filen er udgivelse $nr, men databasen kender kun til {$status['db']}.";
    } elseif (!$status['rod_db']) {
        $faults[] = "Roden er ikke den, databasen har for udgivelse $nr.";
    }
    if ($status['hoved'] !== null) {
        $faults[] = "Logbogen passer ikke med det hoved, udgivelse {$status['hoved']} har underskrevet. Den er ændret bagefter.";
    }
    return $faults;
}
