<?php
declare(strict_types=1);

require_once __DIR__ . '/_scores.php';

const NAME_LIMIT = 3;
const NEW_NAMES_PER_DAY = 20;
const WRONG_KEYS = 10;
const WRONG_KEY_WINDOW = 600;
const NAME_LIFE = 31536000;
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BLOCK_EXACT = [
    'fuk',
    'fck',
    'fuc',
    'sex',
    'sexy',
    'ass',
    'naz',
    'nazi',
    'nazis',
    'kkk',
    'fag',
    'dik',
    'cum',
    'pik',
    'lud',
    'hor',
    'hore',
    'røv',
    'kuk',
    'nig',
    'ngr',
    'tit',
    'tits',
    'xxx',
    'anal',
    'anus',
    'cock',
    'dick',
    'piss',
    'pis',
    'slut',
    'twat',
    'rape',
    'lort',
    'bøsse',
    'mongol',
    'idiot',
    'bmo',
    'bolle',
    'ost',
    'admin',
    'bolle med ost',
    'ost med bolle',
];
const BLOCK_PART = [
    'fuck',
    'shit',
    'bitch',
    'cunt',
    'whore',
    'nigg',
    'neger',
    'faggot',
    'retard',
    'penis',
    'pussy',
    'dildo',
    'porn',
    'fisse',
    'kusse',
    'luder',
    'kneppe',
    'pikhoved',
    'perker',
    'spasser',
    'kælling',
    'hitler',
    'pædofil',
    'voldtægt',
    'jødesvin',
];

function name_fold(string $n): string
{
    static $seen = [];
    if (isset($seen[$n])) {
        return $seen[$n];
    }
    $f = class_exists('Normalizer') ? (string) Normalizer::normalize($n, Normalizer::FORM_KC) : $n;
    $f = strtr(str_replace([' ', '-'], '', mb_strtolower($f, 'UTF-8')), [
        '0' => 'o',
        '1' => 'l',
        'i' => 'l',
        '5' => 's',
    ]);
    if (count($seen) > 20000) {
        $seen = [];
    }
    return $seen[$n] = $f;
}

function name_clean($n): ?string
{
    if (!is_string($n)) {
        return null;
    }
    if (class_exists('Normalizer')) {
        $n = Normalizer::normalize($n, Normalizer::FORM_KC);
        if (!is_string($n)) {
            return null;
        }
    }
    $len = mb_strlen($n, 'UTF-8');
    if (
        $len < 3 ||
        $len > 12 ||
        !preg_match('/^[a-zæøåäöüé0-9]+(?:[ -][a-zæøåäöüé0-9]+)?$/iuD', $n)
    ) {
        return null;
    }
    return $n;
}

function name_blocked(string $n): bool
{
    static $exact = null,
        $part = null;
    $exact ??= array_map('name_fold', BLOCK_EXACT);
    $part ??= array_map('name_fold', BLOCK_PART);
    $f = name_fold($n);
    if (in_array($f, $exact, true)) {
        return true;
    }
    foreach ($part as $p) {
        if (str_contains($f, $p)) {
            return true;
        }
    }
    return false;
}

function key_clean($k): ?string
{
    if (!is_string($k)) {
        return null;
    }
    $k = strtoupper(str_replace(['-', ' '], '', $k));
    return strlen($k) === 16 && strspn($k, KEY_ALPHABET) === 16 ? $k : null;
}

function key_hash(string $k): string
{
    return hash_hmac('sha256', 'bmo-navn-v1|' . $k, secret());
}

function names_db(): PDO
{
    $f = data_dir() . '/navne.sqlite';
    $db = new PDO('sqlite:' . $f, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000');
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() === 1) {
        return $db;
    }
    $l = fopen(data_dir() . '/navne.lock', 'c');
    flock($l, LOCK_EX);
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() !== 1) {
        @chmod($f, 0600);
        $db->exec('PRAGMA journal_mode = WAL');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS navne (id INTEGER PRIMARY KEY, fold TEXT NOT NULL UNIQUE, navn TEXT NOT NULL, kode TEXT NOT NULL, oprettet INTEGER NOT NULL, sidst INTEGER NOT NULL)',
        );
        $db->exec('CREATE INDEX IF NOT EXISTS navne_kode ON navne (kode)');
        $db->exec('CREATE INDEX IF NOT EXISTS navne_sidst ON navne (sidst)');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS nye (net TEXT NOT NULL, dag TEXT NOT NULL, antal INTEGER NOT NULL, PRIMARY KEY (net, dag))',
        );
        $db->exec('CREATE TABLE IF NOT EXISTS fejl (net TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS fejl_net ON fejl (net, t)');
        $db->exec('CREATE TABLE IF NOT EXISTS drift (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
        $db->exec('PRAGMA user_version = 1');
    }
    flock($l, LOCK_UN);
    fclose($l);
    return $db;
}

function names_net(): string
{
    $a = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $b = @inet_pton($a);
    if ($b !== false && strlen($b) === 16) {
        $a =
            substr($b, 0, 12) === str_repeat("\0", 10) . "\xff\xff"
                ? (string) inet_ntop(substr($b, 12))
                : bin2hex(substr($b, 0, 8)) . '::/64';
    }
    return substr(
        hash_hmac('sha256', $a, hash_hmac('sha256', 'navn-ip|' . date('Y-m-d'), secret(), true)),
        0,
        32,
    );
}

function name_owner(PDO $db, string $fold): ?array
{
    $q = $db->prepare('SELECT * FROM navne WHERE fold = ?');
    $q->execute([$fold]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

function names_of(PDO $db, string $hash): array
{
    $q = $db->prepare('SELECT fold, navn FROM navne WHERE kode = ? ORDER BY oprettet, id');
    $q->execute([$hash]);
    return $q->fetchAll(PDO::FETCH_KEY_PAIR);
}

function names_new_today(PDO $db, string $net): int
{
    $db->prepare('DELETE FROM nye WHERE dag <> ?')->execute([date('Y-m-d')]);
    $q = $db->prepare('SELECT antal FROM nye WHERE net = ? AND dag = ?');
    $q->execute([$net, date('Y-m-d')]);
    return (int) $q->fetchColumn();
}

function name_check(PDO $db, string $name, string $hash): void
{
    $row = name_owner($db, name_fold($name));
    if ($row) {
        if (!hash_equals($row['kode'], $hash)) {
            reply(400, ['error' => 'optaget']);
        }
        return;
    }
    if (count(names_of($db, $hash)) >= NAME_LIMIT) {
        reply(400, ['error' => 'graense']);
    }
    if (names_new_today($db, names_net()) >= NEW_NAMES_PER_DAY) {
        reply(429, ['error' => 'rate']);
    }
}

function name_claim(PDO $db, string $name, string $hash, callable $undo): void
{
    $fold = name_fold($name);
    $now = time();
    $net = names_net();
    $db->exec('BEGIN IMMEDIATE');
    $row = name_owner($db, $fold);
    $error = null;
    if ($row && !hash_equals($row['kode'], $hash)) {
        $error = 'optaget';
    } elseif (!$row && count(names_of($db, $hash)) >= NAME_LIMIT) {
        $error = 'graense';
    } elseif (!$row && names_new_today($db, $net) >= NEW_NAMES_PER_DAY) {
        $error = 'rate';
    }
    if ($error !== null) {
        $db->exec('ROLLBACK');
        $undo();
        reply($error === 'rate' ? 429 : 400, ['error' => $error]);
    }
    if ($row) {
        $db->prepare('UPDATE navne SET navn = ?, sidst = ? WHERE id = ?')->execute([
            $name,
            $now,
            $row['id'],
        ]);
    } else {
        $db->prepare(
            'INSERT INTO navne (fold, navn, kode, oprettet, sidst) VALUES (?, ?, ?, ?, ?)',
        )->execute([$fold, $name, $hash, $now, $now]);
        $db->prepare(
            'INSERT INTO nye (net, dag, antal) VALUES (?, ?, 1) ON CONFLICT (net, dag) DO UPDATE SET antal = antal + 1',
        )->execute([$net, date('Y-m-d')]);
    }
    $db->exec('COMMIT');
}

function names_labels(PDO $db, array $folds): array
{
    $folds = array_values(array_unique($folds));
    if (!$folds) {
        return [];
    }
    $q = $db->prepare(
        'SELECT fold, navn FROM navne WHERE fold IN (' .
            implode(',', array_fill(0, count($folds), '?')) .
            ')',
    );
    $q->execute($folds);
    return $q->fetchAll(PDO::FETCH_KEY_PAIR);
}

function names_expire(PDO $names, array $db, int $now, bool $force = false): array
{
    $day = date('Y-m-d', $now);
    if (
        !$force &&
        $names->query("SELECT v FROM drift WHERE k = 'udloeb'")->fetchColumn() === $day
    ) {
        return $db;
    }
    $names->prepare('DELETE FROM navne WHERE sidst < ?')->execute([$now - NAME_LIFE]);
    $names->prepare('DELETE FROM nye WHERE dag <> ?')->execute([$day]);
    $names
        ->prepare('DELETE FROM fejl WHERE t < ?')
        ->execute([max($now - WRONG_KEY_WINDOW, strtotime($day))]);
    $names
        ->prepare(
            "INSERT INTO drift (k, v) VALUES ('udloeb', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v",
        )
        ->execute([$day]);
    $old = [];
    foreach (score_lists($db) as $k) {
        foreach ($db[$k] as $r) {
            if ($r['t'] < $now - NAME_LIFE) {
                $old[] = name_fold($r['n']);
            }
        }
    }
    $owned = names_labels($names, $old);
    return scores_without(
        $db,
        fn($r) => $r['t'] < $now - NAME_LIFE && !isset($owned[name_fold($r['n'])]),
    );
}

function names_join(PDO $db, string $hash, array $own, $med): array
{
    $k = key_clean($med);
    $other = $k === null ? $hash : key_hash($k);
    if ($other === $hash) {
        return $own;
    }
    $db->exec('BEGIN IMMEDIATE');
    if (count(names_of($db, $hash)) + count(names_of($db, $other)) > NAME_LIMIT) {
        $db->exec('ROLLBACK');
        reply(400, ['error' => 'graense']);
    }
    $db->prepare('UPDATE navne SET kode = ? WHERE kode = ?')->execute([$hash, $other]);
    $db->exec('COMMIT');
    return names_of($db, $hash);
}

function key_owner(PDO $db, $kode): array
{
    $k = key_clean($kode);
    if ($k === null) {
        reply(400, ['error' => 'kode']);
    }
    $net = names_net();
    $db->prepare('DELETE FROM fejl WHERE t < ?')->execute([time() - WRONG_KEY_WINDOW]);
    $q = $db->prepare('SELECT COUNT(*) FROM fejl WHERE net = ?');
    $q->execute([$net]);
    $wrong = (int) $q->fetchColumn();
    $q->closeCursor();
    if ($wrong >= WRONG_KEYS) {
        reply(429, ['error' => 'rate']);
    }
    $hash = key_hash($k);
    $own = names_of($db, $hash);
    if (!$own) {
        key_wrong($db, $net);
    }
    return [$hash, $own, $net];
}

function key_wrong(PDO $db, string $net): never
{
    $db->prepare('INSERT INTO fejl (net, t) VALUES (?, ?)')->execute([$net, time()]);
    reply(400, ['error' => 'kode']);
}

function names_action(string $action, array $in): never
{
    $db = names_db();
    if ($action === 'slip') {
        $name = name_clean($in['navn'] ?? null);
        if ($name === null) {
            reply(400, ['error' => 'name']);
        }
    }
    [$hash, $own, $net] = key_owner($db, $in['kode'] ?? null);
    if ($action === 'navne') {
        reply(200, ['navne' => array_values(names_join($db, $hash, $own, $in['med'] ?? null))]);
    }
    $fold = name_fold($name);
    $row = name_owner($db, $fold);
    if (!$row || !hash_equals($row['kode'], $hash)) {
        key_wrong($db, $net);
    }
    if (!scores_rewrite(fn($s) => scores_without($s, fn($r) => name_fold($r['n']) === $fold))) {
        reply(500, ['error' => 'server']);
    }
    $db->prepare('DELETE FROM navne WHERE id = ?')->execute([$row['id']]);
    unset($own[$fold]);
    reply(200, ['ok' => true, 'navne' => array_values($own)]);
}
