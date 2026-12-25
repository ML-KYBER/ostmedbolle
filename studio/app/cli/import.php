<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/import.php';

return [
    'importer' => [
        'help' => 'Henter stederne ind fra en fil: importer <fil.json> [--igen]',
        'run' => static function (array $args): int {
            $again = in_array('--igen', $args, true);
            $files = array_values(
                array_filter($args, static fn(string $arg): bool => $arg !== '--igen'),
            );
            if (count($files) !== 1 || str_starts_with($files[0], '--')) {
                echo "Brug: importer <fil.json> [--igen]\n";
                return 2;
            }
            $text = @file_get_contents($files[0]);
            $data = $text === false ? null : json_decode($text, true, 16);
            $places = is_array($data) ? $data['steder'] ?? null : null;
            if (!is_array($places) || $places === [] || !array_is_list($places)) {
                echo "Filen kan ikke læses som en liste af steder.\n";
                return 2;
            }
            foreach ($places as $index => $place) {
                $problem = import_problem($place);
                if ($problem !== null) {
                    echo 'Sted ' . ($index + 1) . ' har en fejl i feltet ' . $problem . ".\n";
                    return 2;
                }
            }
            $result = import_places($places, $again);
            if (is_string($result)) {
                echo $result === 'findes'
                    ? "Der er allerede steder. Brug --igen for at hente dem ind på ny.\n"
                    : "Papirkurven er ikke tom. Gendan eller ryd den først.\n";
                return 1;
            }
            if (is_array($data['stationer'] ?? null) && stations_save($data['stationer'])) {
                echo "Stationslisten er opdateret.\n";
            }
            echo 'Hentet ' .
                $result['steder'] .
                ' steder og ' .
                $result['besoeg'] .
                " besøg ind.\n";
            return 0;
        },
    ],
    'ryd' => [
        'help' => 'Tømmer papirkurven for alt, der er slettet for mere end 30 dage siden',
        'run' => static function (): int {
            $count = tx(static fn(): int => bin_purge(null));
            echo 'Ryddet: ' . $count . " ting.\n";
            return 0;
        },
    ],
];
