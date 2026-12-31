<?php
declare(strict_types=1);

const SCHEMA_VERSION = 4;

const SCHEMA = [
    'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v BLOB NOT NULL)',
    'CREATE TABLE IF NOT EXISTS medlem (
        id TEXT PRIMARY KEY,
        navn BLOB NOT NULL,
        haandtag BLOB NOT NULL,
        haandtag_h TEXT NOT NULL UNIQUE,
        oprettet INTEGER NOT NULL,
        fjernet INTEGER
    )',
    'CREATE TABLE IF NOT EXISTS passkey (
        id TEXT PRIMARY KEY,
        medlem TEXT NOT NULL REFERENCES medlem (id),
        kid_h TEXT NOT NULL UNIQUE,
        kid BLOB NOT NULL,
        pk BLOB NOT NULL,
        alg INTEGER NOT NULL,
        taeller INTEGER NOT NULL DEFAULT 0,
        enhed BLOB NOT NULL,
        prf INTEGER NOT NULL DEFAULT 0,
        synk INTEGER NOT NULL DEFAULT 0,
        oprettet INTEGER NOT NULL,
        brugt INTEGER
    )',
    'CREATE INDEX IF NOT EXISTS passkey_medlem ON passkey (medlem)',
    'CREATE TABLE IF NOT EXISTS invitation (
        id TEXT PRIMARY KEY,
        kode_h TEXT NOT NULL UNIQUE,
        navn BLOB NOT NULL,
        medlem TEXT REFERENCES medlem (id),
        udloeber INTEGER NOT NULL,
        brugt INTEGER
    )',
    'CREATE TABLE IF NOT EXISTS session (
        id TEXT PRIMARY KEY,
        h TEXT NOT NULL UNIQUE,
        medlem TEXT NOT NULL REFERENCES medlem (id) ON DELETE CASCADE,
        passkey TEXT NOT NULL REFERENCES passkey (id) ON DELETE CASCADE,
        oprettet INTEGER NOT NULL,
        "set" INTEGER NOT NULL,
        trin INTEGER NOT NULL,
        handling TEXT
    )',
    'CREATE INDEX IF NOT EXISTS session_medlem ON session (medlem)',
    'CREATE INDEX IF NOT EXISTS session_passkey ON session (passkey)',
    'CREATE TABLE IF NOT EXISTS udfordring (
        id TEXT PRIMARY KEY,
        h TEXT NOT NULL UNIQUE,
        art TEXT NOT NULL,
        session TEXT REFERENCES session (id) ON DELETE CASCADE,
        invitation TEXT REFERENCES invitation (id) ON DELETE CASCADE,
        udloeber INTEGER NOT NULL
    )',
    'CREATE TABLE IF NOT EXISTS forsoeg (
        n TEXT NOT NULL,
        vindue INTEGER NOT NULL,
        antal INTEGER NOT NULL,
        PRIMARY KEY (n, vindue)
    )',
    'CREATE TABLE IF NOT EXISTS sted (
        id TEXT PRIMARY KEY,
        slug_h TEXT NOT NULL UNIQUE,
        slug BLOB NOT NULL,
        navn BLOB NOT NULL,
        "by" BLOB,
        lat BLOB,
        lon BLOB,
        bun BLOB,
        t BLOB,
        web BLOB,
        menu BLOB,
        lukket BLOB,
        skjult INTEGER NOT NULL DEFAULT 0,
        slettet INTEGER,
        udgivet INTEGER,
        rev INTEGER NOT NULL DEFAULT 1,
        oprettet INTEGER NOT NULL,
        aendret INTEGER NOT NULL
    )',
    'CREATE TABLE IF NOT EXISTS besoeg (
        id TEXT PRIMARY KEY,
        sted TEXT NOT NULL REFERENCES sted (id),
        uid TEXT NOT NULL UNIQUE,
        dato BLOB,
        bolle BLOB,
        smor BLOB,
        ost BLOB,
        kaffe BLOB,
        sodt BLOB,
        ostetype BLOB,
        pris BLOB,
        pris_kit BLOB,
        link BLOB,
        note BLOB,
        skjult INTEGER NOT NULL DEFAULT 0,
        slettet INTEGER,
        rev INTEGER NOT NULL DEFAULT 1,
        oprettet INTEGER NOT NULL,
        aendret INTEGER NOT NULL
    )',
    'CREATE INDEX IF NOT EXISTS besoeg_sted ON besoeg (sted)',
    'CREATE TABLE IF NOT EXISTS kladde (
        id TEXT PRIMARY KEY,
        medlem TEXT NOT NULL REFERENCES medlem (id),
        boks BLOB NOT NULL,
        rev INTEGER NOT NULL DEFAULT 1,
        aendret INTEGER NOT NULL
    )',
    'CREATE TABLE IF NOT EXISTS e2e (
        passkey TEXT PRIMARY KEY REFERENCES passkey (id) ON DELETE CASCADE,
        x BLOB NOT NULL,
        k BLOB NOT NULL,
        sk BLOB NOT NULL,
        hold BLOB,
        hold_nr INTEGER,
        oprettet INTEGER NOT NULL,
        aftryk BLOB
    )',
    'CREATE TABLE IF NOT EXISTS hold (
        nr INTEGER PRIMARY KEY,
        ed BLOB NOT NULL,
        ml BLOB NOT NULL,
        medlem TEXT NOT NULL REFERENCES medlem (id),
        oprettet INTEGER NOT NULL,
        skift INTEGER,
        forrige BLOB
    )',
    'CREATE TABLE IF NOT EXISTS aendring (
        id TEXT PRIMARY KEY,
        medlem TEXT NOT NULL REFERENCES medlem (id),
        tid INTEGER NOT NULL,
        tabel TEXT NOT NULL,
        raekke TEXT NOT NULL,
        foer BLOB,
        fortrudt INTEGER
    )',
    'CREATE INDEX IF NOT EXISTS aendring_raekke ON aendring (tabel, raekke)',
    'CREATE TABLE IF NOT EXISTS kandidat (
        id TEXT PRIMARY KEY,
        nr INTEGER NOT NULL,
        tid INTEGER NOT NULL,
        rod TEXT NOT NULL,
        log TEXT NOT NULL,
        udloeber INTEGER NOT NULL
    )',
    'CREATE TABLE IF NOT EXISTS udgivelse (
        nr INTEGER PRIMARY KEY,
        tid INTEGER NOT NULL,
        medlem TEXT NOT NULL REFERENCES medlem (id),
        rod TEXT NOT NULL,
        noegle INTEGER NOT NULL,
        antal INTEGER NOT NULL,
        log TEXT
    )',
    'CREATE TABLE IF NOT EXISTS logbog (
        nr INTEGER PRIMARY KEY,
        tid INTEGER NOT NULL,
        medlem TEXT REFERENCES medlem (id),
        art TEXT NOT NULL,
        tekst BLOB NOT NULL,
        kaede TEXT NOT NULL,
        aaben TEXT
    )',
];

const SCHEMA_UPGRADE = [
    'ALTER TABLE e2e ADD COLUMN aftryk BLOB',
    'ALTER TABLE udgivelse ADD COLUMN log TEXT',
    'ALTER TABLE logbog ADD COLUMN aaben TEXT',
];

const SCHEMA_ROTATION = [
    'ALTER TABLE session ADD COLUMN handling TEXT',
    'ALTER TABLE hold ADD COLUMN skift INTEGER',
    'ALTER TABLE hold ADD COLUMN forrige BLOB',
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
    'hold' => ['nr', ['ed', 'ml', 'forrige']],
    'aendring' => ['id', ['foer']],
    'logbog' => ['nr', ['tekst']],
];

const SEALED_LOOKUPS = [
    ['passkey', 'kid_h', 'kid', 'kid'],
    ['medlem', 'haandtag_h', 'haandtag', 'haandtag'],
    ['sted', 'slug_h', 'slug', 'slug'],
];

function schema_version(PDO $conn): mixed
{
    try {
        $row = pdo_run($conn, "SELECT v FROM meta WHERE k = 'schema'")->fetch();
    } catch (PDOException) {
        return null;
    }
    if ($row === false) {
        return null;
    }
    key_use(schema_key_version($row['v']));
    return open_sealed('meta', 'v', 'schema', $row['v']);
}

function schema_ready(PDO $conn): bool
{
    $version = schema_version($conn);
    if ($version === null || in_array($version, range(1, SCHEMA_VERSION - 1), true)) {
        return false;
    }
    if ($version !== SCHEMA_VERSION) {
        throw new RuntimeException('skema');
    }
    return true;
}

/** @return int<0, 255> */
function schema_key_version(mixed $blob): int
{
    if (!is_string($blob) || strlen($blob) < 2 || $blob[0] !== "\x01") {
        throw new RuntimeException('skema');
    }
    return ord($blob[1]);
}

function schema_upgrade(PDO $conn): void
{
    $conn->exec('BEGIN IMMEDIATE');
    try {
        $version = schema_version($conn);
        if ($version === 1) {
            schema_add_open_links($conn);
        }
        if ($version < 3) {
            schema_drop_open_links($conn);
        }
        foreach (SCHEMA_ROTATION as $statement) {
            $conn->exec($statement);
        }
        pdo_run($conn, "UPDATE meta SET v = ? WHERE k = 'schema'", [
            seal('meta', 'v', 'schema', SCHEMA_VERSION),
        ]);
        $conn->exec('COMMIT');
    } catch (Throwable $error) {
        $conn->exec('ROLLBACK');
        throw $error;
    }
}

/**
 * Until version 3 the open links were made without a salt. Only those a signed list or the next
 * line refers to stay.
 */
function schema_drop_open_links(PDO $conn): void
{
    $conn->exec(
        "UPDATE logbog SET aaben = NULL
         WHERE nr < (SELECT MAX(nr) FROM logbog)
             AND nr + 1 NOT IN (SELECT nr FROM logbog WHERE art = 'udgiv')",
    );
}

/** Version 2 gives every line of the logbook a second link, which can be checked without a key. */
function schema_add_open_links(PDO $conn): void
{
    foreach (SCHEMA_UPGRADE as $statement) {
        $conn->exec($statement);
    }
    $previous = str_repeat("\0", 32);
    $rows = pdo_run($conn, 'SELECT nr, tid, medlem, art, tekst FROM logbog ORDER BY nr');
    foreach ($rows->fetchAll() as $row) {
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
        pdo_run($conn, 'UPDATE logbog SET aaben = ? WHERE nr = ?', [$open, $row['nr']]);
        $previous = sodium_hex2bin($open);
    }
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
        foreach ($rows as $key => $blob) {
            pdo_run($conn, 'INSERT INTO meta (k, v) VALUES (?, ?)', [$key, $blob]);
        }
        $conn->exec('COMMIT');
    } catch (Throwable $error) {
        $conn->exec('ROLLBACK');
        throw $error;
    }
}
