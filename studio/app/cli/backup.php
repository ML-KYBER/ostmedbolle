<?php
declare(strict_types=1);

const BACKUP_MAGIC = "BMOS\x01";
const BACKUP_CHUNK = 65536;
const BACKUP_BOX = 1661;
const BACKUP_KEY_ROW = 'backup-noegle';

$fingerprint = static function (string $x, string $k): string {
    return implode(' ', str_split(substr(hash('sha256', $x . $k), 0, 16), 4));
};

$publicKey = static function (): ?array {
    $blob = db_run('SELECT v FROM meta WHERE k = ?', [BACKUP_KEY_ROW])->fetchColumn();
    if ($blob === false) {
        return null;
    }
    $value = open_sealed('meta', 'v', BACKUP_KEY_ROW, $blob);
    if (
        !is_array($value) ||
        !is_string($value['x'] ?? null) ||
        !is_string($value['k'] ?? null) ||
        !is_int($value['tid'] ?? null)
    ) {
        throw new RuntimeException('backupnoegle');
    }
    return [
        'x' => b64u_decode($value['x']),
        'k' => b64u_decode($value['k']),
        'tid' => $value['tid'],
    ];
};

$wrap = static function (string $secret, string $x, string $k, string $name): string {
    $reply = pq_call([
        'op' => 'pak',
        'hemmelighed' => b64u($secret),
        'x' => b64u($x),
        'k' => b64u($k),
        'aad' => b64u('bmo-studio/v1/backup|' . $name),
    ]);
    $box =
        $reply['ok'] === true && is_string($reply['boks'] ?? null)
            ? b64u_decode($reply['boks'])
            : '';
    if (strlen($box) !== BACKUP_BOX) {
        throw new RuntimeException('pak');
    }
    return $box;
};

$folder = static function (): string {
    $dir = data_dir_ready() . '/backup';
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('backupmappe');
    }
    chmod($dir, 0700);
    return $dir;
};

$freeName = static function (string $dir): string {
    $base = 'studio-' . date('Y-m-d', now());
    $name = $base . '.bmo';
    for ($n = 2; file_exists($dir . '/' . $name); $n++) {
        $name = $base . '-' . $n . '.bmo';
    }
    return $name;
};

$snapshot = static function (string $copy): array {
    db()
        ->prepare('VACUUM INTO ?')
        ->execute([$copy]);
    chmod($copy, 0600);
    $conn = new PDO('sqlite:' . $copy, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $conn->exec('PRAGMA journal_mode = WAL');
    if ($conn->query('PRAGMA integrity_check')->fetchColumn() !== 'ok') {
        throw new RuntimeException('kopi');
    }
    $head = $conn
        ->query('SELECT nr, kaede, aaben FROM logbog ORDER BY nr DESC LIMIT 1')
        ->fetch(PDO::FETCH_ASSOC);
    $conn = null;
    return $head === false
        ? ['nr' => 0, 'kaede' => str_repeat('0', 64), 'aaben' => str_repeat('0', 64)]
        : [
            'nr' => (int) $head['nr'],
            'kaede' => (string) $head['kaede'],
            'aaben' => (string) $head['aaben'],
        ];
};

$entries = static function (string $copy): array {
    clearstatcache();
    $files = ['studio.sqlite' => [$copy]];
    foreach (scandir(keys_dir()) ?: [] as $file) {
        if (preg_match('/^master-[1-9][0-9]{0,2}\.key$/D', $file)) {
            $files['noegler/' . $file] = (string) file_get_contents(keys_dir() . '/' . $file);
        }
    }
    $published = data_dir() . '/udgivet.json';
    if (is_file($published)) {
        $files['udgivet.json'] = (string) file_get_contents($published);
    }
    return $files;
};

$writeStream = static function ($out, string $key, string $prefix, array $parts): void {
    [$state, $header] = sodium_crypto_secretstream_xchacha20poly1305_init_push($key);
    if (fwrite($out, $prefix . $header) === false) {
        throw new RuntimeException('skriv');
    }
    $ad = $prefix . $header;
    $buffer = '';
    $push = static function (string $plain, int $tag) use (&$state, $out, $ad): void {
        $sealed = sodium_crypto_secretstream_xchacha20poly1305_push($state, $plain, $ad, $tag);
        if (fwrite($out, pack('N', strlen($sealed)) . $sealed) === false) {
            throw new RuntimeException('skriv');
        }
    };
    $add = static function (string $bytes) use (&$buffer, $push): void {
        $buffer .= $bytes;
        while (strlen($buffer) >= BACKUP_CHUNK) {
            $push(
                substr($buffer, 0, BACKUP_CHUNK),
                SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE,
            );
            $buffer = substr($buffer, BACKUP_CHUNK);
        }
    };
    foreach ($parts as $name => $part) {
        $size = is_array($part) ? filesize($part[0]) : strlen($part);
        $add(pack('n', strlen($name)) . $name . pack('J', $size));
        if (!is_array($part)) {
            $add($part);
            continue;
        }
        $in = fopen($part[0], 'rb');
        if ($in === false) {
            throw new RuntimeException('laes');
        }
        try {
            $read = 0;
            while (!feof($in)) {
                $chunk = (string) fread($in, BACKUP_CHUNK);
                $read += strlen($chunk);
                $add($chunk);
            }
        } finally {
            fclose($in);
        }
        if ($read !== $size) {
            throw new RuntimeException('laes');
        }
    }
    $push($buffer, SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL);
    sodium_memzero($state);
};

$make = static function (array $recipient) use (
    $folder,
    $freeName,
    $snapshot,
    $entries,
    $wrap,
    $writeStream,
): array {
    return setup_lock(static function () use (
        $recipient,
        $folder,
        $freeName,
        $snapshot,
        $entries,
        $wrap,
        $writeStream,
    ): array {
        $dir = $folder();
        $name = $freeName($dir);
        $copy = $dir . '/.kopi-' . bin2hex(random_bytes(8)) . '.sqlite';
        $temp = $dir . '/.ny-' . bin2hex(random_bytes(8));
        $key = sodium_crypto_secretstream_xchacha20poly1305_keygen();
        try {
            $head = $snapshot($copy);
            $files = $entries($copy);
            $list = [];
            foreach ($files as $entry => $part) {
                $list[$entry] = is_array($part)
                    ? [
                        'stoerrelse' => filesize($part[0]),
                        'sha256' => hash_file('sha256', $part[0]),
                    ]
                    : ['stoerrelse' => strlen($part), 'sha256' => hash('sha256', $part)];
            }
            $manifest = json_encode(
                [
                    'v' => 1,
                    'fil' => $name,
                    'tid' => gmdate('Y-m-d\TH:i:s\Z', now()),
                    'noegle' => key_version(),
                    'logbog' => $head,
                    'filer' => $list,
                ],
                SEAL_JSON,
            );
            $box = $wrap($key, $recipient['x'], $recipient['k'], $name);
            $prefix = BACKUP_MAGIC . chr(strlen($name)) . $name . $box;
            $out = fopen($temp, 'xb');
            if ($out === false) {
                throw new RuntimeException('skriv');
            }
            try {
                $parts = ['manifest.json' => $manifest] + $files;
                $writeStream($out, $key, $prefix, $parts);
                fflush($out);
                fsync($out);
            } finally {
                fclose($out);
            }
            chmod($temp, 0600);
            if (!rename($temp, $dir . '/' . $name)) {
                throw new RuntimeException('skriv');
            }
        } finally {
            sodium_memzero($key);
            foreach (
                [$temp, $copy, $copy . '-wal', $copy . '-shm', $copy . '-journal']
                as $leftover
            ) {
                if (is_file($leftover)) {
                    unlink($leftover);
                }
            }
        }
        $size = (int) filesize($dir . '/' . $name);
        tx(static fn() => log_append('backup', null, ['fil' => $name, 'stoerrelse' => $size]));
        return ['fil' => $name, 'stoerrelse' => $size, 'logbog' => $head['nr']];
    });
};

$kilobytes = static fn(int $bytes): string => number_format(
    max(1, (int) ceil($bytes / 1024)),
    0,
    ',',
    '.',
) . ' kB';

return [
    'backup' => [
        'help' => 'Laver en forseglet backup, som kun kan åbnes hjemme med den private nøgle',
        'run' => static function (array $args) use ($publicKey, $make, $kilobytes): int {
            $recipient = $publicKey();
            if ($recipient === null) {
                echo "Der er ingen backupnøgle endnu. Lav den hjemme med backup-key.mjs, og gem den her med: backup noegle <x> <k>\n";
                return 1;
            }
            try {
                $result = $make($recipient);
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
        'run' => static function (array $args) use ($publicKey, $wrap, $fingerprint): int {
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
                $wrap(random_bytes(32), $x, $k, 'studio-proeve.bmo');
            } catch (Throwable) {
                echo "Nøglen kan ikke bruges. Intet er ændret.\n";
                return 1;
            }
            $old = $publicKey();
            $print = $fingerprint($x, $k);
            tx(static function () use ($x, $k, $print): void {
                db_run(
                    'INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v',
                    [
                        BACKUP_KEY_ROW,
                        seal('meta', 'v', BACKUP_KEY_ROW, [
                            'x' => b64u($x),
                            'k' => b64u($k),
                            'tid' => now(),
                        ]),
                    ],
                );
                log_append('backup', null, ['noegle' => $print]);
            });
            if ($old !== null) {
                echo 'Den gamle backupnøgle (' .
                    $fingerprint($old['x'], $old['k']) .
                    ") er erstattet.\n";
            }
            echo 'Backupnøglen er gemt. Fingeraftryk: ' . $print . ".\n";
            echo "Tjek, at det er det samme, som backup-key.mjs viste.\n";
            return 0;
        },
    ],
    'backup vis' => [
        'help' => 'Viser backupnøglen og de backups, der findes',
        'run' => static function (array $args) use ($publicKey, $fingerprint, $kilobytes): int {
            $recipient = $publicKey();
            echo $recipient === null
                ? "Ingen backupnøgle endnu.\n"
                : 'Backupnøgle ' .
                    $fingerprint($recipient['x'], $recipient['k']) .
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
