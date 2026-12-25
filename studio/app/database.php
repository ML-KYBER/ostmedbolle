<?php
declare(strict_types=1);

const SCHEMA_VERSION = 2;

const SCHEMA = [
    'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v BLOB NOT NULL)',
    'CREATE TABLE IF NOT EXISTS medlem (id TEXT PRIMARY KEY, navn BLOB NOT NULL, haandtag BLOB NOT NULL, haandtag_h TEXT NOT NULL UNIQUE, oprettet INTEGER NOT NULL, fjernet INTEGER)',
    'CREATE TABLE IF NOT EXISTS passkey (id TEXT PRIMARY KEY, medlem TEXT NOT NULL REFERENCES medlem (id), kid_h TEXT NOT NULL UNIQUE, kid BLOB NOT NULL, pk BLOB NOT NULL, alg INTEGER NOT NULL, taeller INTEGER NOT NULL DEFAULT 0, enhed BLOB NOT NULL, prf INTEGER NOT NULL DEFAULT 0, synk INTEGER NOT NULL DEFAULT 0, oprettet INTEGER NOT NULL, brugt INTEGER)',
    'CREATE INDEX IF NOT EXISTS passkey_medlem ON passkey (medlem)',
    'CREATE TABLE IF NOT EXISTS invitation (id TEXT PRIMARY KEY, kode_h TEXT NOT NULL UNIQUE, navn BLOB NOT NULL, medlem TEXT REFERENCES medlem (id), udloeber INTEGER NOT NULL, brugt INTEGER)',
    'CREATE TABLE IF NOT EXISTS session (id TEXT PRIMARY KEY, h TEXT NOT NULL UNIQUE, medlem TEXT NOT NULL REFERENCES medlem (id) ON DELETE CASCADE, passkey TEXT NOT NULL REFERENCES passkey (id) ON DELETE CASCADE, oprettet INTEGER NOT NULL, "set" INTEGER NOT NULL, trin INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS session_medlem ON session (medlem)',
    'CREATE INDEX IF NOT EXISTS session_passkey ON session (passkey)',
    'CREATE TABLE IF NOT EXISTS udfordring (id TEXT PRIMARY KEY, h TEXT NOT NULL UNIQUE, art TEXT NOT NULL, session TEXT REFERENCES session (id) ON DELETE CASCADE, invitation TEXT REFERENCES invitation (id) ON DELETE CASCADE, udloeber INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS forsoeg (n TEXT NOT NULL, vindue INTEGER NOT NULL, antal INTEGER NOT NULL, PRIMARY KEY (n, vindue))',
    'CREATE TABLE IF NOT EXISTS sted (id TEXT PRIMARY KEY, slug_h TEXT NOT NULL UNIQUE, slug BLOB NOT NULL, navn BLOB NOT NULL, "by" BLOB, lat BLOB, lon BLOB, bun BLOB, t BLOB, web BLOB, menu BLOB, lukket BLOB, skjult INTEGER NOT NULL DEFAULT 0, slettet INTEGER, udgivet INTEGER, rev INTEGER NOT NULL DEFAULT 1, oprettet INTEGER NOT NULL, aendret INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS besoeg (id TEXT PRIMARY KEY, sted TEXT NOT NULL REFERENCES sted (id), uid TEXT NOT NULL UNIQUE, dato BLOB, bolle BLOB, smor BLOB, ost BLOB, kaffe BLOB, sodt BLOB, ostetype BLOB, pris BLOB, pris_kit BLOB, link BLOB, note BLOB, skjult INTEGER NOT NULL DEFAULT 0, slettet INTEGER, rev INTEGER NOT NULL DEFAULT 1, oprettet INTEGER NOT NULL, aendret INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS besoeg_sted ON besoeg (sted)',
    'CREATE TABLE IF NOT EXISTS kladde (id TEXT PRIMARY KEY, medlem TEXT NOT NULL REFERENCES medlem (id), boks BLOB NOT NULL, rev INTEGER NOT NULL DEFAULT 1, aendret INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS e2e (passkey TEXT PRIMARY KEY REFERENCES passkey (id) ON DELETE CASCADE, x BLOB NOT NULL, k BLOB NOT NULL, sk BLOB NOT NULL, hold BLOB, hold_nr INTEGER, oprettet INTEGER NOT NULL, aftryk BLOB)',
    'CREATE TABLE IF NOT EXISTS hold (nr INTEGER PRIMARY KEY, ed BLOB NOT NULL, ml BLOB NOT NULL, medlem TEXT NOT NULL REFERENCES medlem (id), oprettet INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS aendring (id TEXT PRIMARY KEY, medlem TEXT NOT NULL REFERENCES medlem (id), tid INTEGER NOT NULL, tabel TEXT NOT NULL, raekke TEXT NOT NULL, foer BLOB, fortrudt INTEGER)',
    'CREATE INDEX IF NOT EXISTS aendring_raekke ON aendring (tabel, raekke)',
    'CREATE TABLE IF NOT EXISTS kandidat (id TEXT PRIMARY KEY, nr INTEGER NOT NULL, tid INTEGER NOT NULL, rod TEXT NOT NULL, log TEXT NOT NULL, udloeber INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS udgivelse (nr INTEGER PRIMARY KEY, tid INTEGER NOT NULL, medlem TEXT NOT NULL REFERENCES medlem (id), rod TEXT NOT NULL, noegle INTEGER NOT NULL, antal INTEGER NOT NULL, log TEXT)',
    'CREATE TABLE IF NOT EXISTS logbog (nr INTEGER PRIMARY KEY, tid INTEGER NOT NULL, medlem TEXT REFERENCES medlem (id), art TEXT NOT NULL, tekst BLOB NOT NULL, kaede TEXT NOT NULL, aaben TEXT)',
];

const SCHEMA_UPGRADE = [
    'ALTER TABLE e2e ADD COLUMN aftryk BLOB',
    'ALTER TABLE udgivelse ADD COLUMN log TEXT',
    'ALTER TABLE logbog ADD COLUMN aaben TEXT',
];

const SEALED_COLUMNS = [
    'meta' => ['k', ['v']],
    'medlem' => ['id', ['navn', 'haandtag']],
    'passkey' => ['id', ['kid', 'pk', 'enhed']],
    'invitation' => ['id', ['navn']],
    'sted' => ['id', ['slug', 'navn', 'by', 'lat', 'lon', 'bun', 't', 'web', 'menu', 'lukket']],
    'besoeg' => [
        'id',
        [
            'dato',
            'bolle',
            'smor',
            'ost',
            'kaffe',
            'sodt',
            'ostetype',
            'pris',
            'pris_kit',
            'link',
            'note',
        ],
    ],
    'kladde' => ['id', ['boks']],
    'e2e' => ['passkey', ['x', 'k', 'sk', 'hold', 'aftryk']],
    'hold' => ['nr', ['ed', 'ml']],
    'aendring' => ['id', ['foer']],
    'logbog' => ['nr', ['tekst']],
];

const SEALED_LOOKUPS = [
    ['passkey', 'kid_h', 'kid', 'kid'],
    ['medlem', 'haandtag_h', 'haandtag', 'haandtag'],
    ['sted', 'slug_h', 'slug', 'slug'],
];

function data_dir_ready(): string
{
    $dir = data_dir();
    if (!is_dir($dir) && !@mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('data');
    }
    if ((fileperms($dir) & 0777) !== 0700) {
        chmod($dir, 0700);
    }
    return $dir;
}

function setup_lock(callable $fn): mixed
{
    static $depth = 0;
    if ($depth > 0) {
        return $fn();
    }
    $handle = fopen(data_dir_ready() . '/studio.lock', 'c');
    if ($handle === false || !flock($handle, LOCK_EX)) {
        throw new RuntimeException('laas');
    }
    $depth++;
    try {
        return $fn();
    } finally {
        $depth--;
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $file = data_dir_ready() . '/studio.sqlite';
    $conn = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $conn->exec('PRAGMA busy_timeout = 5000');
    $conn->exec('PRAGMA foreign_keys = ON');
    $conn->exec('PRAGMA secure_delete = ON');
    if (!schema_ready($conn)) {
        setup_lock(static function () use ($conn): void {
            if (!schema_ready($conn)) {
                schema_stored($conn) === 1 ? schema_upgrade($conn) : schema_create($conn);
            }
        });
    }
    $pdo = $conn;
    return $pdo;
}

function schema_ready(PDO $conn): bool
{
    try {
        $blob = $conn->query("SELECT v FROM meta WHERE k = 'schema'")->fetchColumn();
    } catch (PDOException) {
        return false;
    }
    if ($blob === false) {
        return false;
    }
    key_use(schema_key_version($blob));
    $version = open_sealed('meta', 'v', 'schema', $blob);
    if ($version === 1) {
        return false;
    }
    if ($version !== SCHEMA_VERSION) {
        throw new RuntimeException('skema');
    }
    return true;
}

function schema_stored(PDO $conn): ?int
{
    try {
        $blob = $conn->query("SELECT v FROM meta WHERE k = 'schema'")->fetchColumn();
    } catch (PDOException) {
        return null;
    }
    if ($blob === false) {
        return null;
    }
    key_use(schema_key_version($blob));
    $version = open_sealed('meta', 'v', 'schema', $blob);
    return is_int($version) ? $version : null;
}

function schema_upgrade(PDO $conn): void
{
    $conn->exec('BEGIN IMMEDIATE');
    try {
        foreach (SCHEMA_UPGRADE as $statement) {
            $conn->exec($statement);
        }
        $previous = str_repeat("\0", 32);
        $update = $conn->prepare('UPDATE logbog SET aaben = ? WHERE nr = ?');
        foreach (
            $conn->query('SELECT nr, tid, medlem, art, tekst FROM logbog ORDER BY nr')->fetchAll()
            as $row
        ) {
            $text = open_sealed('logbog', 'tekst', (string) $row['nr'], $row['tekst']);
            if (!is_string($text)) {
                throw new RuntimeException('skema');
            }
            $open = log_open_link(
                $previous,
                (int) $row['nr'],
                (int) $row['tid'],
                $row['medlem'],
                (string) $row['art'],
                $text,
            );
            $update->execute([$open, $row['nr']]);
            $previous = hex2bin($open);
        }
        $schema = $conn->prepare("UPDATE meta SET v = ? WHERE k = 'schema'");
        $schema->bindValue(1, seal('meta', 'v', 'schema', SCHEMA_VERSION), PDO::PARAM_LOB);
        $schema->execute();
        $conn->exec('COMMIT');
    } catch (Throwable $e) {
        $conn->exec('ROLLBACK');
        throw $e;
    }
}

function schema_key_version(mixed $blob): int
{
    if (!is_string($blob) || strlen($blob) < 2 || $blob[0] !== "\x01") {
        throw new RuntimeException('skema');
    }
    return ord($blob[1]);
}

function key_sync(): void
{
    key_use(
        schema_key_version(db()->query("SELECT v FROM meta WHERE k = 'schema'")->fetchColumn()),
    );
}

function schema_create(PDO $conn): void
{
    key_use(key_newest());
    $rows = [
        'schema' => seal('meta', 'v', 'schema', SCHEMA_VERSION),
        'logbog' => seal('meta', 'v', 'logbog', ['nr' => 0, 'kaede' => str_repeat('0', 64)]),
    ];
    $conn->exec('PRAGMA journal_mode = WAL');
    $conn->exec('BEGIN IMMEDIATE');
    try {
        foreach (SCHEMA as $statement) {
            $conn->exec($statement);
        }
        $insert = $conn->prepare('INSERT INTO meta (k, v) VALUES (?, ?)');
        foreach ($rows as $key => $blob) {
            $insert->bindValue(1, $key);
            $insert->bindValue(2, $blob, PDO::PARAM_LOB);
            $insert->execute();
        }
        $conn->exec('COMMIT');
    } catch (Throwable $e) {
        $conn->exec('ROLLBACK');
        throw $e;
    }
}

function db_run(string $sql, array $params = []): PDOStatement
{
    $statement = db()->prepare($sql);
    $list = array_is_list($params);
    foreach ($params as $key => $value) {
        $type = match (true) {
            $value === null => PDO::PARAM_NULL,
            is_int($value), is_bool($value) => PDO::PARAM_INT,
            is_string($value) && str_starts_with($value, "\x01") => PDO::PARAM_LOB,
            default => PDO::PARAM_STR,
        };
        $statement->bindValue(
            $list ? $key + 1 : $key,
            is_bool($value) ? (int) $value : $value,
            $type,
        );
    }
    $statement->execute();
    return $statement;
}

function in_tx(): bool
{
    return db()->inTransaction();
}

function tx(callable $fn): mixed
{
    $pdo = db();
    if ($pdo->inTransaction()) {
        return $fn();
    }
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        key_sync();
        $result = $fn();
        $pdo->exec('COMMIT');
        return $result;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->exec('ROLLBACK');
        }
        throw $e;
    }
}
