<?php
declare(strict_types=1);

const BACKUP_MAGIC = "BMOS\x01";
const BACKUP_CHUNK = 65536;
const BACKUP_BOX = 1661;
const BACKUP_KEY_ROW = 'backup-noegle';

/** @return array{x: string, k: string, tid: int}|null the public half of the key kept at home */
function backup_key(): ?array
{
    $value = meta_read(BACKUP_KEY_ROW);
    if ($value === null) {
        return null;
    }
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
}

function backup_key_save(string $x, string $k): void
{
    tx(static function () use ($x, $k): void {
        meta_write(BACKUP_KEY_ROW, ['x' => b64u($x), 'k' => b64u($k), 'tid' => now()]);
        log_append('backup', null, ['noegle' => backup_fingerprint($x, $k)]);
    });
}

function backup_fingerprint(string $x, string $k): string
{
    return implode(' ', str_split(substr(hash('sha256', $x . $k), 0, 16), 4));
}

function backup_wrap(string $secret, string $x, string $k, string $name): string
{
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
}

function backup_folder(): string
{
    $dir = data_dir_ready() . '/backup';
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('backupmappe');
    }
    chmod($dir, 0700);
    return $dir;
}

function backup_free_name(string $dir): string
{
    $base = 'studio-' . date('Y-m-d', now());
    $name = $base . '.bmo';
    for ($n = 2; file_exists($dir . '/' . $name); $n++) {
        $name = $base . '-' . $n . '.bmo';
    }
    return $name;
}

/** Page by page: the statement that copies a database needs SQLite 3.27, and a host can be older. */
function backup_copy(string $copy): void
{
    db();
    $from = new SQLite3(data_dir() . '/studio.sqlite', SQLITE3_OPEN_READONLY);
    $from->enableExceptions(true);
    $from->busyTimeout(5000);
    $to = new SQLite3($copy);
    $to->enableExceptions(true);
    chmod($copy, 0600);
    $from->backup($to);
    $from->close();
    // The pages of deleted rows came along.
    $to->exec('VACUUM');
    $to->close();
}

/** @return array{nr: int, kaede: string, aaben: string} the last line of the logbook in the copy */
function backup_snapshot(string $copy): array
{
    backup_copy($copy);
    $conn = new PDO('sqlite:' . $copy, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $conn->exec('PRAGMA journal_mode = WAL');
    if (pdo_run($conn, 'PRAGMA integrity_check')->fetchColumn() !== 'ok') {
        throw new RuntimeException('kopi');
    }
    $head = pdo_run(
        $conn,
        'SELECT nr, kaede, aaben FROM logbog ORDER BY nr DESC LIMIT 1',
    )->fetch() ?: ['nr' => 0, 'kaede' => str_repeat('0', 64), 'aaben' => str_repeat('0', 64)];
    return [
        'nr' => (int) $head['nr'],
        'kaede' => (string) $head['kaede'],
        'aaben' => (string) $head['aaben'],
    ];
}

/** @return array<string, string> the small files, by their name in the backup */
function backup_files(): array
{
    $files = [];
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
}

/**
 * @param array{nr: int, kaede: string, aaben: string} $head
 * @param array<string, string> $files
 */
function backup_manifest(string $name, array $head, string $copy, array $files): string
{
    clearstatcache();
    $list = [
        'studio.sqlite' => [
            'stoerrelse' => filesize($copy),
            'sha256' => hash_file('sha256', $copy),
        ],
    ];
    foreach ($files as $entry => $text) {
        $list[$entry] = ['stoerrelse' => strlen($text), 'sha256' => hash('sha256', $text)];
    }
    return json_exact([
        'v' => 1,
        'fil' => $name,
        'tid' => gmdate('Y-m-d\TH:i:s\Z', now()),
        'noegle' => key_version(),
        'logbog' => $head,
        'filer' => $list,
    ]);
}

/** @return array{fil: string, stoerrelse: int, logbog: int} */
function backup_make(string $x, string $k): array
{
    return setup_lock(static function () use ($x, $k): array {
        $dir = backup_folder();
        $name = backup_free_name($dir);
        $copy = $dir . '/.kopi-' . bin2hex(random_bytes(8)) . '.sqlite';
        $temp = $dir . '/.ny-' . bin2hex(random_bytes(8));
        $key = sodium_crypto_secretstream_xchacha20poly1305_keygen();
        try {
            $head = backup_snapshot($copy);
            $files = backup_files();
            $manifest = backup_manifest($name, $head, $copy, $files);
            $box = backup_wrap($key, $x, $k, $name);
            $prefix = BACKUP_MAGIC . pack('C', strlen($name)) . $name . $box;
            backup_write($temp, $key, $prefix, backup_plain($manifest, $copy, $files));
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
}

/** @param iterable<string> $plain */
function backup_write(string $path, string $key, string $prefix, iterable $plain): void
{
    $out = fopen($path, 'xb');
    if ($out === false) {
        throw new RuntimeException('skriv');
    }
    try {
        backup_seal($out, $key, $prefix, $plain);
        fflush($out);
        fsync($out);
    } finally {
        fclose($out);
    }
}

/**
 * Every file in turn: the length of its name, its name, its size, and what is in it.
 *
 * @param array<string, string> $files
 * @return Generator<int, string>
 */
function backup_plain(string $manifest, string $copy, array $files): Generator
{
    yield backup_head('manifest.json', strlen($manifest)) . $manifest;
    $size = (int) filesize($copy);
    yield backup_head('studio.sqlite', $size);
    $in = fopen($copy, 'rb');
    if ($in === false) {
        throw new RuntimeException('laes');
    }
    try {
        $read = 0;
        while (!feof($in)) {
            $chunk = (string) fread($in, BACKUP_CHUNK);
            $read += strlen($chunk);
            yield $chunk;
        }
    } finally {
        fclose($in);
    }
    if ($read !== $size) {
        throw new RuntimeException('laes');
    }
    foreach ($files as $name => $text) {
        yield backup_head($name, strlen($text)) . $text;
    }
}

function backup_head(string $name, int $size): string
{
    return pack('n', strlen($name)) . $name . pack('J', $size);
}

/**
 * Seals in chunks of the same size. The last one is marked, so a backup cut short shows.
 *
 * @param resource $out
 * @param iterable<string> $plain
 */
function backup_seal($out, string $key, string $prefix, iterable $plain): void
{
    [$state, $header] = sodium_crypto_secretstream_xchacha20poly1305_init_push($key);
    $aad = $prefix . $header;
    if (fwrite($out, $aad) === false) {
        throw new RuntimeException('skriv');
    }
    $push = static function (string $bytes, int $tag) use (&$state, $out, $aad): void {
        $sealed = sodium_crypto_secretstream_xchacha20poly1305_push($state, $bytes, $aad, $tag);
        if (fwrite($out, pack('N', strlen($sealed)) . $sealed) === false) {
            throw new RuntimeException('skriv');
        }
    };
    $buffer = '';
    foreach ($plain as $bytes) {
        $buffer .= $bytes;
        while (strlen($buffer) >= BACKUP_CHUNK) {
            $push(
                substr($buffer, 0, BACKUP_CHUNK),
                SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE,
            );
            $buffer = substr($buffer, BACKUP_CHUNK);
        }
    }
    $push($buffer, SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL);
    sodium_memzero($state);
}
