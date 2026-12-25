<?php
declare(strict_types=1);

const PQ_LIMIT = 1048576;
const PQ_SECONDS = 5.0;
const PQ_CACHE = 600;

final class PqError extends RuntimeException {}

function pq_call(array $request): array
{
    try {
        $input = json_encode($request, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
    } catch (JsonException) {
        throw new PqError('format');
    }
    if (strlen($input) > PQ_LIMIT) {
        throw new PqError('stor');
    }
    $pipes = [];
    try {
        $process = proc_open(
            [config('node'), app_dir() . '/pq.mjs'],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
            app_dir(),
            [],
        );
    } catch (Throwable) {
        throw new PqError('start');
    }
    if (!is_resource($process)) {
        throw new PqError('start');
    }
    try {
        $output = pq_exchange($pipes, $input);
    } catch (Throwable $e) {
        foreach ($pipes as $pipe) {
            if (is_resource($pipe)) {
                fclose($pipe);
            }
        }
        proc_terminate($process, 9);
        proc_close($process);
        throw $e instanceof PqError ? $e : new PqError('node');
    }
    $status = proc_close($process);
    try {
        $reply = json_decode($output, true, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new PqError('svar');
    }
    if ($status !== 0 || !is_array($reply) || !is_bool($reply['ok'] ?? null)) {
        throw new PqError('node');
    }
    return $reply;
}

function pq_exchange(array $pipes, string $input): string
{
    foreach ($pipes as $pipe) {
        stream_set_blocking($pipe, false);
    }
    $deadline = microtime(true) + PQ_SECONDS;
    $output = '';
    $errors = 0;
    $written = 0;
    $open = [1 => $pipes[1], 2 => $pipes[2]];
    $stdin = $pipes[0];
    while ($open !== [] || $stdin !== null) {
        $left = $deadline - microtime(true);
        if ($left <= 0) {
            throw new PqError('tid');
        }
        $read = array_values($open);
        $write = $stdin === null ? [] : [$stdin];
        $except = null;
        if (
            stream_select(
                $read,
                $write,
                $except,
                (int) $left,
                (int) (fmod($left, 1.0) * 1000000),
            ) === false
        ) {
            throw new PqError('node');
        }
        if ($write !== []) {
            $sent = fwrite($stdin, substr($input, $written, 65536));
            if ($sent === false) {
                throw new PqError('node');
            }
            $written += $sent;
            if ($written >= strlen($input)) {
                fclose($stdin);
                $stdin = null;
            }
        }
        foreach ($read as $pipe) {
            $chunk = (string) fread($pipe, 65536);
            if ($pipe === $pipes[1]) {
                $output .= $chunk;
            } else {
                $errors += strlen($chunk);
            }
            if (strlen($output) > PQ_LIMIT || $errors > PQ_LIMIT) {
                throw new PqError('stor');
            }
            if (feof($pipe)) {
                fclose($pipe);
                $open = array_filter($open, static fn($item): bool => $item !== $pipe);
            }
        }
    }
    return $output;
}

function pq_healthy(): bool
{
    $cached = pq_cached();
    if ($cached !== null) {
        return $cached;
    }
    $handle = fopen(data_dir_ready() . '/pq.lock', 'c');
    if ($handle === false || !flock($handle, LOCK_EX)) {
        throw new RuntimeException('laas');
    }
    try {
        $cached = pq_cached();
        if ($cached !== null) {
            return $cached;
        }
        try {
            $reply = pq_call(['op' => 'selvtest']);
            $healthy =
                $reply['ok'] === true &&
                ($reply['mlkem'] ?? null) === true &&
                ($reply['mldsa'] ?? null) === true;
        } catch (PqError) {
            $healthy = false;
        }
        tx(
            static fn() => db_run(
                'INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v',
                ['puls', seal('meta', 'v', 'puls', ['tid' => now(), 'pq' => $healthy])],
            ),
        );
        return $healthy;
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function pq_cached(): ?bool
{
    $blob = db_run('SELECT v FROM meta WHERE k = ?', ['puls'])->fetchColumn();
    if ($blob === false) {
        return null;
    }
    $value = open_sealed('meta', 'v', 'puls', $blob);
    if (!is_array($value) || !is_int($value['tid'] ?? null) || !is_bool($value['pq'] ?? null)) {
        return null;
    }
    $age = now() - $value['tid'];
    return $age >= 0 && $age < PQ_CACHE ? $value['pq'] : null;
}
