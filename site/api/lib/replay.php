<?php
declare(strict_types=1);

require_once __DIR__ . '/recording.php';

const REPLAY_SECONDS = 10;
const REPLAYS_AT_ONCE = 4;
const REPLAY_WAIT_SECONDS = 5;

/**
 * A place among the replays that run at the same time, held until it is closed.
 *
 * @return resource
 */
function replay_slot()
{
    $deadline = microtime(true) + REPLAY_WAIT_SECONDS;
    do {
        for ($i = 0; $i < REPLAYS_AT_ONCE; $i++) {
            $slot = open_file(data_folder() . "/replay-$i.lock", 'c');
            if (flock($slot, LOCK_EX | LOCK_NB)) {
                return $slot;
            }
            fclose($slot);
        }
        usleep(50000);
    } while (microtime(true) < $deadline);
    refuse(503, 'server');
}

/** @param array<string, mixed> $run */
function replayed_score(PDO $db, array $run): int
{
    $sql = 'SELECT body FROM chunks WHERE nonce = ? ORDER BY seq';
    $chunks = query($db, $sql, [$run['nonce']])->fetchAll(PDO::FETCH_COLUMN);
    $job = sprintf(
        '{"game":"%s","v":%d,"head":%s,"chunks":[%s]}',
        $run['game'],
        SIMULATION_VERSION,
        $run['head'],
        implode(',', $chunks),
    );
    $result = replay($job);
    if ($result === null) {
        release_run($db, $run['nonce']);
        refuse(503, 'server');
    }
    $score = $result['score'] ?? null;
    $complete = ($result['ok'] ?? false) && ($result['end'] ?? null) === (int) $run['tick'];
    if (!$complete || !is_int($score)) {
        refuse(400, ($result['error'] ?? '') === 'version' ? 'version' : 'score');
    }
    return $score;
}

/**
 * A replay that takes too long would do so again, so its run is not given back.
 *
 * @return array<mixed>|null null when the replay itself could not run
 */
function replay(string $job): ?array
{
    $node = node_binary();
    $script = dirname(__DIR__, 2) . '/assets/js/games/sim/verify.js';
    if ($node === null || !is_file($script) || !function_exists('proc_open')) {
        return null;
    }
    $process = proc_open(
        [$node, $script],
        [['pipe', 'r'], ['pipe', 'w'], ['file', '/dev/null', 'w']],
        $pipes,
    );
    if (!is_resource($process)) {
        return null;
    }
    fwrite($pipes[0], $job);
    fclose($pipes[0]);
    $output = read_until($pipes[1], microtime(true) + REPLAY_SECONDS);
    fclose($pipes[1]);
    if ($output === null) {
        proc_terminate($process, 9);
    }
    proc_close($process);
    if ($output === null) {
        refuse(400, 'lang');
    }
    $result = json_decode($output, true);
    return is_array($result) && ($result['error'] ?? '') !== 'server' ? $result : null;
}

/**
 * @param resource $pipe
 * @return string|null null when it was still open at the deadline
 */
function read_until($pipe, float $deadline): ?string
{
    stream_set_blocking($pipe, false);
    $output = '';
    while (!feof($pipe) && microtime(true) < $deadline) {
        $ready = [$pipe];
        $none = null;
        if (stream_select($ready, $none, $none, 1) > 0) {
            $output .= (string) fread($pipe, 65536);
        }
    }
    return feof($pipe) ? $output : null;
}

function node_binary(): ?string
{
    $places = [
        (string) getenv('BMO_NODE'),
        '/usr/bin/node',
        '/usr/local/bin/node',
        '/opt/homebrew/bin/node',
    ];
    return array_find($places, fn(string $place): bool => $place !== '' && is_executable($place));
}
