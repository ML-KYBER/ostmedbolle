<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/key-rotation.php';

$stamp = static fn(string $file): string => date('Y-m-d H:i', (int) filemtime($file));

return [
    'noegler vis' => [
        'help' => 'Viser nøglefilerne, og hvilken der er i brug',
        'run' => static function () use ($stamp): int {
            $current = key_version();
            foreach (array_keys(master_keys()) as $version) {
                $file = keys_dir() . '/master-' . $version . '.key';
                echo 'Nøgle ' .
                    $version .
                    '  ' .
                    basename($file) .
                    '  lavet ' .
                    $stamp($file) .
                    ($version === $current ? '  i brug' : '  ikke i brug') .
                    "\n";
            }
            foreach (glob(keys_dir() . '/udgaaet/master-*.key*') ?: [] as $file) {
                $version = (int) substr(basename($file), 7);
                echo 'Nøgle ' .
                    $version .
                    '  ' .
                    basename($file) .
                    '  lavet ' .
                    $stamp($file) .
                    "  udgået, ligger i noegler/udgaaet/\n";
            }
            return 0;
        },
    ],
    'noegler roter' => [
        'help' => 'Laver en ny hovednøgle og forsegler alt igen. Alle skal logge ind igen',
        'run' => static function (): int {
            $result = rotate_master_key();
            echo 'Ny nøgle i brug: nøgle ' .
                $result['version'] .
                '. ' .
                $result['vaerdier'] .
                " værdier er forseglet igen.\n";
            echo "Alle er logget ud og skal logge ind igen.\n";
            if ($result['udgaaet'] !== []) {
                echo 'De gamle nøglefiler ligger nu i noegler/udgaaet/: ' .
                    implode(', ', $result['udgaaet']) .
                    ".\n";
                echo "Studio bruger dem ikke mere, og en backup fra før skiftet har sin egen nøgle med.\n";
                echo "Slet dem for altid med: php studio_admin.php noegler slet <nummer>\n";
            }
            return 0;
        },
    ],
    'noegler slet' => [
        'help' => 'Sletter en udgået nøgle for altid: noegler slet <nummer>',
        'run' => static function (array $args): int {
            if (count($args) !== 1 || !preg_match('/^[1-9][0-9]{0,2}$/D', $args[0])) {
                echo "Brug: php studio_admin.php noegler slet <nummer>\n";
                return 2;
            }
            $version = (int) $args[0];
            $result = delete_retired_key($version);
            $refusal = match ($result['afvist']) {
                'ibrug' => 'Nøgle ' . $version . ' er i brug og kan ikke slettes.',
                'mangler' => 'Der ligger ingen udgået nøgle ' . $version . ' i noegler/udgaaet/.',
                'forseglet' => 'Nøgle ' .
                    $version .
                    ' slettes ikke. Værdier forseglet med den i databasen: ' .
                    $result['vaerdier'] .
                    '.',
                null => null,
            };
            if ($refusal !== null) {
                echo $refusal . "\n";
                return 1;
            }
            echo 'Nøgle ' . $version . " er slettet for altid.\n";
            return 0;
        },
    ],
];
