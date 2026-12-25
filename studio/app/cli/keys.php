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
                echo "Studio bruger dem ikke mere, men en backup fra før skiftet kan kun åbnes med dem.\n";
            }
            return 0;
        },
    ],
];
