<?php
declare(strict_types=1);

return [
    'logbog tjek' => [
        'help' => 'Tjekker, at logbogens kæde er hel',
        'run' => static function (array $args): int {
            $check = log_verify();
            if ($check['hel']) {
                echo 'Logbogen er hel: ' . $check['antal'] . " linjer.\n";
                return 0;
            }
            echo 'Logbogen er brudt ved linje ' . $check['brud'] . ' (' . $check['antal'] . " linjer).\n";
            return 1;
        },
    ],
    'logbog vis' => [
        'help' => 'Viser de seneste linjer: logbog vis [antal]',
        'run' => static function (array $args): int {
            $count = $args[0] ?? '20';
            if (!ctype_digit($count) || (int) $count < 1) {
                echo "Brug: logbog vis [antal]\n";
                return 2;
            }
            foreach (array_reverse(log_lines(null, (int) $count)) as $line) {
                $text = $line['tekst'] === null ? '(kan ikke læses)' : json_encode($line['tekst'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                echo str_pad((string) $line['nr'], 6, ' ', STR_PAD_LEFT) . '  ' . date('Y-m-d H:i', $line['tid']) . '  ' . str_pad($line['art'], 8) . str_pad($line['medlem'] ?? '-', 18) . $text . '  ' . substr($line['kaede'], 0, 12) . "\n";
            }
            return 0;
        },
    ],
];
