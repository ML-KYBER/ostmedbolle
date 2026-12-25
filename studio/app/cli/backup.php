<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/backup.php';

$kilobytes = static fn(int $bytes): string => number_format(
    max(1, (int) ceil($bytes / 1024)),
    0,
    ',',
    '.',
) . ' kB';

return [
    'backup' => [
        'help' => 'Laver en forseglet backup, som kun kan åbnes hjemme med den private nøgle',
        'run' => static function () use ($kilobytes): int {
            $recipient = backup_key();
            if ($recipient === null) {
                echo "Der er ingen backupnøgle endnu. Lav den hjemme med backup-key.mjs, og gem den her med: backup noegle <x> <k>\n";
                return 1;
            }
            try {
                $result = backup_make($recipient['x'], $recipient['k']);
            } catch (PqError) {
                echo "Backuppen blev ikke lavet: Node kunne ikke forsegle nøglen.\n";
                return 1;
            }
            echo 'Backup lavet: backup/' .
                $result['fil'] .
                ' (' .
                $kilobytes($result['stoerrelse']) .
                ', logbog til linje ' .
                $result['logbog'] .
                ").\n";
            echo "Den kan kun åbnes hjemme med den private nøgle.\n";
            return 0;
        },
    ],
    'backup noegle' => [
        'help' => 'Gemmer backupnøglens offentlige halvdel: backup noegle <x> <k>',
        'run' => static function (array $args): int {
            try {
                if (count($args) !== 2) {
                    throw new InvalidArgumentException('brug');
                }
                $x = b64u_decode($args[0]);
                $k = b64u_decode($args[1]);
                if (strlen($x) !== 32 || strlen($k) !== 1568) {
                    throw new InvalidArgumentException('laengde');
                }
            } catch (InvalidArgumentException) {
                echo "Brug: backup noegle <x> <k>, som backup-key.mjs skrev dem.\n";
                return 2;
            }
            try {
                backup_wrap(random_bytes(32), $x, $k, 'studio-proeve.bmo');
            } catch (Throwable) {
                echo "Nøglen kan ikke bruges. Intet er ændret.\n";
                return 1;
            }
            $old = backup_key();
            backup_key_save($x, $k);
            if ($old !== null) {
                echo 'Den gamle backupnøgle (' .
                    backup_fingerprint($old['x'], $old['k']) .
                    ") er erstattet.\n";
            }
            echo 'Backupnøglen er gemt. Fingeraftryk: ' . backup_fingerprint($x, $k) . ".\n";
            echo "Tjek, at det er det samme, som backup-key.mjs viste.\n";
            return 0;
        },
    ],
    'backup vis' => [
        'help' => 'Viser backupnøglen og de backups, der findes',
        'run' => static function () use ($kilobytes): int {
            $recipient = backup_key();
            echo $recipient === null
                ? "Ingen backupnøgle endnu.\n"
                : 'Backupnøgle ' .
                    backup_fingerprint($recipient['x'], $recipient['k']) .
                    ', gemt ' .
                    date('Y-m-d H:i', $recipient['tid']) .
                    "\n";
            $files = glob(data_dir() . '/backup/studio-*.bmo') ?: [];
            usort(
                $files,
                static fn(string $a, string $b): int => filemtime($a) <=> filemtime($b) ?:
                strcmp($a, $b),
            );
            if ($files === []) {
                echo "Ingen backups endnu.\n";
                return 0;
            }
            foreach ($files as $file) {
                echo '  ' .
                    str_pad(basename($file), 28) .
                    str_pad($kilobytes((int) filesize($file)), 12) .
                    'lavet ' .
                    date('Y-m-d H:i', (int) filemtime($file)) .
                    "\n";
            }
            return 0;
        },
    ],
];
