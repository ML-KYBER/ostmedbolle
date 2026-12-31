<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/publish-report.php';

$placeName = static function (string $leaf): string {
    $value = json_decode($leaf, true, 64);
    return is_array($value) && is_string($value['navn'] ?? null)
        ? $value['navn'] . ' (' . ($value['slug'] ?? '?') . ')'
        : '(kan ikke læses)';
};

/**
 * The key before counts for the one list it has signed, so the map works until the next publish.
 * Whoever had that key can sign another list, so only one that is in order gets into the site.
 */
$mapKeys = static function (array $team, bool $isGood): string {
    $file = $isGood ? publish_file_shaped() : null;
    $older = $file === null ? null : team_keys($file['noegle']);
    $keys =
        $older === null || $older['nr'] === $team['nr']
            ? ''
            : $older['nr'] . ": ['" . b64u($older['ed']) . "', '" . $file['rod'] . "'], ";
    return 'export const TEAM_KEYS = { ' . $keys . $team['nr'] . ": '" . b64u($team['ed']) . "' };";
};

return [
    'udgivet tjek' => [
        'help' => 'Tjekker den udgivne fil: begge signaturer, roden og hvert sted',
        'run' => static function (): int {
            [$lines, $isGood] = publish_report();
            echo implode("\n", $lines) . "\n";
            return $isGood ? 0 : 1;
        },
    ],
    'udgivet vis' => [
        'help' => 'Viser den seneste udgivelse og dens steder',
        'run' => static function () use ($placeName): int {
            $file = publish_file();
            if (publish_read() === null) {
                echo "Der er ingen udgivelse endnu.\n";
                return 0;
            }
            if (!publish_shape($file)) {
                echo "Filen har ikke den rigtige form.\n";
                return 1;
            }
            echo 'Udgivelse ' . $file['nr'] . "\n";
            echo 'Tid: ' . $file['tid'] . "\n";
            echo 'Nøgle: ' . $file['noegle'] . "\n";
            echo 'Rod: ' . $file['rod'] . "\n";
            echo 'Logbog: ' . $file['log'] . "\n";
            echo 'Steder: ' . count($file['blade']) . "\n";
            foreach ($file['blade'] as $index => $leaf) {
                echo str_pad((string) ($index + 1), 5, ' ', STR_PAD_LEFT) .
                    '  ' .
                    $placeName($leaf) .
                    "\n";
            }
            echo "Kør \"udgivet tjek\" for at tjekke signaturerne.\n";
            return 0;
        },
    ],
    'udgivet udkast' => [
        'help' => 'Viser stederne, som den næste udgivelse vil signere dem, som JSON',
        'run' => static function (): int {
            echo json_exact(public_leaves()) . "\n";
            return 0;
        },
    ],
    'udgivet noegle' => [
        'help' =>
            'Viser holdets offentlige nøgler, som kortet på ostmedbolle.dk tjekker udgivelsen med',
        'run' => static function () use ($mapKeys): int {
            $team = team_keys();
            if ($team === null) {
                echo "Holdet har ingen nøgle endnu.\n";
                return 1;
            }
            echo 'Nøgle: ' . $team['nr'] . "\n";
            echo 'Ed25519: ' . b64u($team['ed']) . "\n";
            echo 'ML-DSA-87: ' .
                strlen($team['ml']) .
                ' bytes, SHA-256 ' .
                hash('sha256', $team['ml']) .
                "\n";
            echo 'Fingeraftryk: ' .
                implode(
                    ' ',
                    str_split(substr(hash('sha256', $team['ed'] . $team['ml']), 0, 32), 4),
                ) .
                "\n";
            [$lines, $isGood] = publish_report();
            echo "Linjen i site/assets/js/places/publication.js:\n" .
                $mapKeys($team, $isGood) .
                "\n";
            if (!$isGood) {
                echo "Den udgivne liste er ikke i orden, så den tæller ikke med:\n" .
                    implode("\n", $lines) .
                    "\n";
            }
            return $isGood ? 0 : 1;
        },
    ],
];
