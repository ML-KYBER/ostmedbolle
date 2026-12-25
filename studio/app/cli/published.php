<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/publish-check.php';

$refusals = [
    'format' => 'Filen har ikke den rigtige form. Den er afvist.',
    'noegle' => 'Filen er signeret med en anden nøgle end holdets. Den er afvist.',
    'ed' => 'Ed25519-signaturen passer ikke. Filen er afvist.',
    'ml' => 'ML-DSA-87-signaturen passer ikke. Filen er afvist.',
    'pq' => 'ML-DSA-87 kunne ikke tjekkes, fordi Node ikke kunne køres. Filen er ikke godkendt.',
    'rod' => 'Roden passer ikke med listen af hashes. Filen er afvist.',
];

$placeName = static function (string $leaf): string {
    $value = json_decode($leaf, true, 64);
    return is_array($value) && is_string($value['navn'] ?? null)
        ? $value['navn'] . ' (' . ($value['slug'] ?? '?') . ')'
        : '(kan ikke læses)';
};

return [
    'udgivet tjek' => [
        'help' => 'Tjekker den udgivne fil: begge signaturer, roden og hvert sted',
        'run' => static function (array $args) use ($refusals): int {
            $status = publish_status();
            if (!$status['fil']) {
                if ($status['db'] === 0) {
                    echo "Der er ingen udgivelse endnu.\n";
                    return 0;
                }
                echo 'Filen mangler, men databasen har udgivelse ' . $status['db'] . ".\n";
                return 1;
            }
            $check = $status['tjek'];
            if ($check === null) {
                echo "Holdet har ingen nøgle, så filen kan ikke tjekkes.\n";
                return 1;
            }
            if ($check['nr'] !== null) {
                echo 'Udgivelse ' .
                    $check['nr'] .
                    ' fra ' .
                    $check['tid'] .
                    ', nøgle ' .
                    $check['noegle'] .
                    ', ' .
                    $check['antal'] .
                    " steder.\n";
            }
            if ($check['fejl'] !== null) {
                echo $refusals[$check['fejl']] . "\n";
                return 1;
            }
            echo "Ed25519: passer.\nML-DSA-87: passer.\nRoden passer med listen af hashes.\n";
            $good = true;
            $kept = count($check['blade']);
            echo $kept . ' af ' . $check['antal'] . " steder passer med deres hash.\n";
            foreach ($check['faldet'] as $index) {
                echo 'Sted nr. ' . ($index + 1) . " passer ikke med sin hash og er taget fra.\n";
                $good = false;
            }
            if ($status['aeldre']) {
                echo 'Filen er udgivelse ' .
                    $check['nr'] .
                    ', men databasens seneste er ' .
                    $status['db'] .
                    ". En ældre fil er lagt tilbage.\n";
                $good = false;
            } elseif ($check['nr'] > $status['db']) {
                echo 'Filen er udgivelse ' .
                    $check['nr'] .
                    ', men databasen kender kun til ' .
                    $status['db'] .
                    ".\n";
                $good = false;
            } elseif (!$status['rod_db']) {
                echo 'Roden er ikke den, databasen har for udgivelse ' . $check['nr'] . ".\n";
                $good = false;
            }
            if ($status['hoved'] !== null) {
                echo 'Logbogen passer ikke med det hoved, udgivelse ' .
                    $status['hoved'] .
                    " har underskrevet. Den er ændret bagefter.\n";
                $good = false;
            }
            echo $good ? "Alt passer.\n" : "Filen er ikke i orden.\n";
            return $good ? 0 : 1;
        },
    ],
    'udgivet vis' => [
        'help' => 'Viser den seneste udgivelse og dens steder',
        'run' => static function (array $args) use ($placeName): int {
            $text = publish_read();
            $file = $text === null ? null : json_decode($text, true, 64);
            if ($text === null) {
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
        'run' => static function (array $args): int {
            echo json_encode(public_leaves(), PUBLISH_JSON) . "\n";
            return 0;
        },
    ],
    'udgivet noegle' => [
        'help' =>
            'Viser holdets offentlige nøgler, som kortet på ostmedbolle.dk tjekker udgivelsen med',
        'run' => static function (array $args): int {
            $team = publish_team();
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
                    str_split(substr(hash('sha256', $team['ed'] . $team['ml']), 0, 16), 4),
                ) .
                "\n";
            return 0;
        },
    ],
];
