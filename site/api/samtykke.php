<?php
declare(strict_types=1);

require __DIR__ . '/_faelles.php';

const SAMTYKKE_GEMT = 25;
const SAMTYKKE_DAG = 2000;
const SAMTYKKE_ID = 10;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reply(405, ['error' => 'method']);
}
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 1024) {
    reply(413, ['error' => 'size']);
}
$in = indgang();
$id = $in['id'] ?? null;
$valg = $in['valg'] ?? null;
$version = $in['v'] ?? null;
if (
    count($in) !== 3 ||
    !is_string($id) ||
    preg_match('/^[A-Za-z0-9_-]{22}$/D', $id) !== 1 ||
    !in_array($valg, ['ja', 'nej'], true) ||
    !is_int($version) ||
    $version < 1 ||
    $version > 99
) {
    reply(400, ['error' => 'input']);
}
$file = data_dir() . '/samtykke.sqlite';
$fresh = !is_file($file);
try {
    $db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    if ($fresh) {
        @chmod($file, 0600);
    }
    $db->exec('PRAGMA busy_timeout = 50');
    $db->exec('PRAGMA secure_delete = ON');
    $db->exec(
        'CREATE TABLE IF NOT EXISTS samtykke (id TEXT NOT NULL, tid INTEGER NOT NULL, valg TEXT NOT NULL, version INTEGER NOT NULL)',
    );
    $db->exec('CREATE INDEX IF NOT EXISTS samtykke_tid ON samtykke (tid)');
    $db->exec('CREATE INDEX IF NOT EXISTS samtykke_id ON samtykke (id)');
    $now = time() + (PHP_SAPI === 'cli-server' ? (int) getenv('BMO_FORSKYD') : 0);
    $db->exec('BEGIN IMMEDIATE');
    try {
        $db->prepare('DELETE FROM samtykke WHERE tid < ?')->execute([
            (int) strtotime('-' . SAMTYKKE_GEMT . ' months', $now),
        ]);
        $today = $db->prepare('SELECT COUNT(*) FROM samtykke WHERE tid > ?');
        $today->execute([$now - 86400]);
        $mine = $db->prepare('SELECT COUNT(*) FROM samtykke WHERE id = ?');
        $mine->execute([$id]);
        if (
            (int) $today->fetchColumn() < SAMTYKKE_DAG &&
            (int) $mine->fetchColumn() < SAMTYKKE_ID
        ) {
            $db->prepare(
                'INSERT INTO samtykke (id, tid, valg, version) VALUES (?, ?, ?, ?)',
            )->execute([$id, $now, $valg, $version]);
        }
        $db->exec('COMMIT');
    } catch (Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }
} catch (Throwable) {
}
http_response_code(204);
