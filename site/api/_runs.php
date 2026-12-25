<?php
declare(strict_types=1);

const SIM_VERSION = 1;
const TICKS = 240;
const MAX_STEP = 480;
const MAX_LAG = 30000;
const MAX_LEAD = 2000;
const BURST = 900;
const MAX_PAUSES = 20;
const RUN_LIFE = 7200;
const RUNS_PER_IP = 300;
const RUN_BYTES = 6000000;
const IP_BYTES = 100000000;
const ALL_BYTES = 400000000;

final class RunError extends Exception {}

function now_ms(): int
{
    return (int) round(microtime(true) * 1000);
}

function runs_db(): PDO
{
    $f = data_dir() . '/spil.sqlite';
    $db = new PDO('sqlite:' . $f, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000');
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() === 2) {
        return $db;
    }
    $l = fopen(data_dir() . '/spil.lock', 'c');
    flock($l, LOCK_EX);
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() !== 2) {
        @chmod($f, 0600);
        $db->exec('PRAGMA journal_mode = WAL');
        $db->exec('DROP TABLE IF EXISTS runs');
        $db->exec('DROP TABLE IF EXISTS chunks');
        $db->exec(
            'CREATE TABLE runs (nonce TEXT PRIMARY KEY, game TEXT NOT NULL, ip TEXT NOT NULL, head TEXT NOT NULL, seq INTEGER NOT NULL, tick INTEGER NOT NULL, last INTEGER NOT NULL, lag REAL NOT NULL, paused INTEGER NOT NULL, pauses INTEGER NOT NULL, size INTEGER NOT NULL, flaw TEXT, done INTEGER NOT NULL, used INTEGER NOT NULL, made INTEGER NOT NULL)',
        );
        $db->exec('CREATE INDEX runs_made ON runs (made)');
        $db->exec('CREATE INDEX runs_ip ON runs (ip, made)');
        $db->exec(
            'CREATE TABLE chunks (nonce TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (nonce, seq))',
        );
        $db->exec('PRAGMA user_version = 2');
    }
    flock($l, LOCK_UN);
    fclose($l);
    return $db;
}

function run_token(string $game): array
{
    $p = '2.' . bin2hex(random_bytes(8)) . '.' . now_ms();
    return ['token' => $p . '.' . run_sign($p, $game), 'seed' => run_seed(explode('.', $p)[1])];
}

function run_sign(string $p, string $game): string
{
    return hash_hmac('sha256', 'spil|' . $p . '.' . $game, secret());
}

function run_seed(string $nonce): int
{
    return (int) hexdec(substr(hash_hmac('sha256', 'frø|' . $nonce, secret()), 0, 8));
}

function run_open(array $in, string $game): array
{
    $token = $in['token'] ?? '';
    $d = explode('.', is_string($token) ? $token : '');
    if (
        count($d) !== 4 ||
        $d[0] !== '2' ||
        !preg_match('/^[0-9a-f]{16}$/', $d[1]) ||
        !ctype_digit($d[2]) ||
        !hash_equals(run_sign($d[0] . '.' . $d[1] . '.' . $d[2], $game), $d[3])
    ) {
        reply(400, ['error' => 'token']);
    }
    $t0 = (int) $d[2];
    if (now_ms() - $t0 > RUN_LIFE * 1000) {
        reply(400, ['error' => 'token']);
    }
    return [$d[1], $t0];
}

function is_whole($v, int $min, int $max): bool
{
    return is_int($v) && $v >= $min && $v <= $max;
}

function chunk_events($ev, int $span): ?array
{
    if (!is_array($ev) || !array_is_list($ev) || count($ev) > 4000) {
        return null;
    }
    $sum = 0;
    foreach ($ev as $e) {
        if (
            !is_array($e) ||
            !array_is_list($e) ||
            count($e) < 2 ||
            count($e) > 5 ||
            !is_whole($e[0], 0, MAX_STEP) ||
            !is_string($e[1]) ||
            !preg_match('/^[a-z]$/', $e[1])
        ) {
            return null;
        }
        for ($i = 2; $i < count($e); $i++) {
            if (!is_whole($e[$i], -1000000, 1000000)) {
                return null;
            }
        }
        $sum += $e[0];
    }
    return $ev && $sum >= $span ? null : $ev;
}

function run_chunk(array $in, string $game, string $ip): array
{
    [$nonce, $t0] = run_open($in, $game);
    $seq = $in['seq'] ?? null;
    $end = $in['end'] ?? null;
    if (!is_whole($seq, 0, 100000) || !is_whole($end, 0, 2000000)) {
        reply(400, ['error' => 'input']);
    }
    $db = runs_db();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $q = $db->prepare('SELECT * FROM runs WHERE nonce = ?');
        $q->execute([$nonce]);
        $run = $q->fetch(PDO::FETCH_ASSOC);
        if (!$run) {
            if ($seq !== 0) {
                throw new RunError('seq');
            }
            $head = $in['head'] ?? null;
            if (!is_array($head) || ($head['v'] ?? null) !== SIM_VERSION) {
                throw new RunError('version');
            }
            if (
                !is_whole($head['w'] ?? null, 1, 20000) ||
                !is_whole($head['h'] ?? null, 1, 20000) ||
                !is_whole($head['top'] ?? null, 0, 20000)
            ) {
                throw new RunError('input');
            }
            $made = time();
            $db->prepare(
                'DELETE FROM chunks WHERE nonce IN (SELECT nonce FROM runs WHERE made < ?)',
            )->execute([$made - RUN_LIFE - 600]);
            $db->prepare('DELETE FROM runs WHERE made < ?')->execute([$made - RUN_LIFE - 600]);
            $c = $db->prepare('SELECT COUNT(*) FROM runs WHERE ip = ? AND made > ?');
            $c->execute([$ip, $made - 600]);
            if ((int) $c->fetchColumn() >= RUNS_PER_IP) {
                throw new RunError('rate');
            }
            $run = [
                'nonce' => $nonce,
                'game' => $game,
                'ip' => $ip,
                'head' => json_encode([
                    'seed' => run_seed($nonce),
                    'w' => $head['w'],
                    'h' => $head['h'],
                    'top' => $head['top'],
                ]),
                'seq' => -1,
                'tick' => 0,
                'last' => $t0,
                'lag' => 0.0,
                'paused' => 0,
                'pauses' => 0,
                'size' => 0,
                'flaw' => null,
                'done' => 0,
                'used' => 0,
                'made' => $made,
            ];
            $db->prepare(
                'INSERT INTO runs (nonce, game, ip, head, seq, tick, last, lag, paused, pauses, size, flaw, done, used, made) VALUES (:nonce, :game, :ip, :head, :seq, :tick, :last, :lag, :paused, :pauses, :size, :flaw, :done, :used, :made)',
            )->execute($run);
        }
        if ($run['flaw'] !== null) {
            throw new RunError($run['flaw']);
        }
        if ($seq <= (int) $run['seq']) {
            $db->exec('COMMIT');
            return ['ok' => true];
        }
        if ($seq !== (int) $run['seq'] + 1 || (int) $run['done']) {
            throw new RunError('seq');
        }
        $span = $end - (int) $run['tick'];
        $ev = chunk_events($in['ev'] ?? null, $span);
        if ($span < 0 || $span > MAX_STEP || $ev === null) {
            throw new RunError('input');
        }
        $q = $db->prepare(
            'SELECT COALESCE(SUM(size), 0), COALESCE(SUM(CASE WHEN ip = ? THEN size END), 0) FROM runs',
        );
        $q->execute([$ip]);
        [$all, $mine] = $q->fetch(PDO::FETCH_NUM);
        if ($all > ALL_BYTES || $mine > IP_BYTES) {
            throw new RunError('rate');
        }
        $now = now_ms();
        $gap = $now - (int) $run['last'];
        $lag = (float) $run['lag'];
        $pause = ($in['p'] ?? 0) === 1;
        $pauses = (int) $run['pauses'] + ($pause ? 1 : 0);
        $done = ($in['done'] ?? 0) === 1;
        $body = json_encode(['end' => $end, 'ev' => $ev]);
        $size = (int) $run['size'] + strlen($body) + 64;
        $flaw = null;
        if ((int) $run['paused']) {
            if ($span !== 0 || $ev) {
                $flaw = 'pause';
            }
        } else {
            $late = $lag > MAX_LAG && $gap > BURST;
            $lag += $gap - ($span * 1000) / TICKS;
            if ($pause) {
                $lag = min($lag, 0.0);
            }
            if ($late || ($done && $lag > MAX_LAG)) {
                $flaw = 'sen';
            }
        }
        if (($end * 1000) / TICKS > $now - $t0 + MAX_LEAD) {
            $flaw ??= 'hurtig';
        }
        if ($pauses > MAX_PAUSES) {
            $flaw ??= 'pauser';
        }
        if ($size > RUN_BYTES) {
            $flaw ??= 'lang';
        }
        if ($flaw !== null) {
            $db->prepare('UPDATE runs SET flaw = ? WHERE nonce = ?')->execute([$flaw, $nonce]);
            run_clear($db, $nonce);
            $db->exec('COMMIT');
            reply(400, ['error' => $flaw]);
        }
        $db->prepare('INSERT INTO chunks (nonce, seq, body) VALUES (?, ?, ?)')->execute([
            $nonce,
            $seq,
            $body,
        ]);
        $db->prepare(
            'UPDATE runs SET seq = ?, tick = ?, last = ?, lag = ?, paused = ?, pauses = ?, size = ?, done = ? WHERE nonce = ?',
        )->execute([$seq, $end, $now, $lag, $pause ? 1 : 0, $pauses, $size, $done ? 1 : 0, $nonce]);
        $db->exec('COMMIT');
        return ['ok' => true];
    } catch (RunError $e) {
        $db->exec('ROLLBACK');
        reply($e->getMessage() === 'rate' ? 429 : 400, ['error' => $e->getMessage()]);
    }
}

function run_clear(PDO $db, string $nonce): void
{
    $db->prepare('DELETE FROM chunks WHERE nonce = ?')->execute([$nonce]);
    $db->prepare('UPDATE runs SET size = 0 WHERE nonce = ?')->execute([$nonce]);
}

function run_release(PDO $db, string $nonce): void
{
    $db->prepare('UPDATE runs SET used = 0 WHERE nonce = ?')->execute([$nonce]);
}

function run_claim(PDO $db, array $in, string $game): array
{
    [$nonce] = run_open($in, $game);
    $q = $db->prepare('SELECT * FROM runs WHERE nonce = ? AND game = ?');
    $q->execute([$nonce, $game]);
    $run = $q->fetch(PDO::FETCH_ASSOC);
    $q->closeCursor();
    if (!$run || (int) $run['used']) {
        reply(400, ['error' => 'token']);
    }
    if ($run['flaw'] !== null) {
        reply(400, ['error' => $run['flaw']]);
    }
    if (!(int) $run['done']) {
        reply(400, ['error' => 'unfinished']);
    }
    $u = $db->prepare('UPDATE runs SET used = 1 WHERE nonce = ? AND used = 0');
    $u->execute([$nonce]);
    if ($u->rowCount() !== 1) {
        reply(400, ['error' => 'token']);
    }
    $c = $db->prepare('SELECT body FROM chunks WHERE nonce = ? ORDER BY seq');
    $c->execute([$nonce]);
    $result = run_verify(
        '{"game":"' .
            $game .
            '","v":' .
            SIM_VERSION .
            ',"head":' .
            $run['head'] .
            ',"chunks":[' .
            implode(',', $c->fetchAll(PDO::FETCH_COLUMN)) .
            ']}',
    );
    if (($result['error'] ?? '') === 'server') {
        run_release($db, $nonce);
        reply(503, ['error' => 'server']);
    }
    if (
        !($result['ok'] ?? false) ||
        !is_int($result['score'] ?? null) ||
        ($result['end'] ?? null) !== (int) $run['tick']
    ) {
        reply(400, ['error' => ($result['error'] ?? '') === 'version' ? 'version' : 'score']);
    }
    return [$nonce, $result['score']];
}

function node_path(): ?string
{
    foreach (
        [getenv('BMO_NODE') ?: '', '/usr/bin/node', '/usr/local/bin/node', '/opt/homebrew/bin/node']
        as $p
    ) {
        if ($p !== '' && is_executable($p)) {
            return $p;
        }
    }
    return null;
}

function run_verify(string $job): array
{
    $node = node_path();
    $script = dirname(__DIR__) . '/assets/js/games/sim/verify.js';
    if ($node === null || !is_file($script) || !function_exists('proc_open')) {
        return ['ok' => false, 'error' => 'server'];
    }
    $p = proc_open(
        [$node, $script],
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']],
        $pipes,
    );
    if (!is_resource($p)) {
        return ['ok' => false, 'error' => 'server'];
    }
    fwrite($pipes[0], $job);
    fclose($pipes[0]);
    stream_set_blocking($pipes[1], false);
    $out = '';
    $deadline = microtime(true) + 30;
    while (!feof($pipes[1]) && microtime(true) < $deadline) {
        $r = [$pipes[1]];
        $w = $e = null;
        if (stream_select($r, $w, $e, 1) > 0) {
            $out .= (string) fread($pipes[1], 65536);
        }
    }
    $timedOut = !feof($pipes[1]);
    fclose($pipes[1]);
    if ($timedOut) {
        proc_terminate($p, 9);
    }
    proc_close($p);
    $result = json_decode($out, true);
    return $timedOut || !is_array($result) ? ['ok' => false, 'error' => 'server'] : $result;
}
