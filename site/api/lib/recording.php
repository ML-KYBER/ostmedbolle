<?php
declare(strict_types=1);

require_once __DIR__ . '/runs.php';

const SIMULATION_VERSION = 1;
const TICKS_PER_SECOND = 240;
const CHUNK_TICKS = 480;
const CHUNK_EVENTS = 4000;
const LAST_CHUNK = 100000;
const LAST_TICK = RUN_SECONDS * TICKS_PER_SECOND;
const MAX_LAG_MS = 30000;
const MAX_LEAD_MS = 2000;
const BURST_MS = 900;
const MAX_PAUSES = 20;
const LARGEST_SIDE = 20000;
const LARGEST_VALUE = 1000000;

final readonly class Chunk
{
    public function __construct(
        public string $nonce,
        public int $started,
        public int $number,
        public int $end,
        public mixed $head,
        public mixed $events,
        public bool $pause,
        public bool $done,
    ) {}
}

/** @param array<mixed> $request */
function read_chunk(array $request, string $game): Chunk
{
    [$nonce, $started] = open_run($request['token'] ?? null, $game);
    $number = $request['seq'] ?? null;
    $end = $request['end'] ?? null;
    if (!is_whole($number, 0, LAST_CHUNK) || !is_whole($end, 0, LAST_TICK)) {
        refuse(400, 'input');
    }
    return new Chunk(
        $nonce,
        $started,
        $number,
        $end,
        $request['head'] ?? null,
        $request['ev'] ?? null,
        ($request['p'] ?? 0) === 1,
        ($request['done'] ?? 0) === 1,
    );
}

/** @return array{ok: true} */
function record_chunk(Chunk $chunk, string $game, string $player): array
{
    $db = runs_database();
    $flaw = transaction($db, fn(): ?string => add_chunk($db, $chunk, $game, $player));
    return $flaw === null ? ['ok' => true] : refuse(400, $flaw);
}

/** @return string|null the flaw that ends the run */
function add_chunk(PDO $db, Chunk $chunk, string $game, string $player): ?string
{
    $run = find_run($db, $chunk->nonce) ?? first_chunk($db, $chunk, $game, $player);
    if ($run['flaw'] !== null) {
        refuse(400, $run['flaw']);
    }
    if ($chunk->number <= (int) $run['seq']) {
        return null;
    }
    if ($chunk->number !== (int) $run['seq'] + 1 || (int) $run['done'] === 1) {
        refuse(400, 'seq');
    }
    $span = $chunk->end - (int) $run['tick'];
    $events = checked_events($chunk->events, $span);
    limit_run_bytes($db, $player);

    $now = now_ms();
    $body = json_encode(['end' => $chunk->end, 'ev' => $events], JSON_THROW_ON_ERROR);
    $size = (int) $run['size'] + strlen($body) + 64;
    $pauses = (int) $run['pauses'] + (int) $chunk->pause;
    $lag = (float) $run['lag'];
    if ((int) $run['paused'] === 1) {
        $flaw = $span !== 0 || $events ? 'pause' : null;
        $lag = rested($lag, $now - (int) $run['last']);
    } else {
        [$flaw, $lag] = pace($chunk, $span, $lag, $now - (int) $run['last']);
    }
    $flaw ??= match (true) {
        ($chunk->end * 1000) / TICKS_PER_SECOND > $now - $chunk->started + MAX_LEAD_MS => 'hurtig',
        $pauses > MAX_PAUSES => 'pauser',
        $size > RUN_BYTES => 'lang',
        default => null,
    };
    if ($flaw !== null) {
        query($db, 'UPDATE runs SET flaw = ? WHERE nonce = ?', [$flaw, $chunk->nonce]);
        clear_run($db, $chunk->nonce);
        return $flaw;
    }
    $row = [$chunk->nonce, $chunk->number, $body];
    query($db, 'INSERT INTO chunks (nonce, seq, body) VALUES (?, ?, ?)', $row);
    query(
        $db,
        'UPDATE runs
         SET
             seq = :seq, tick = :tick, last = :last, lag = :lag, paused = :paused, pauses = :pauses,
             size = :size, done = :done
         WHERE nonce = :nonce',
        [
            'seq' => $chunk->number,
            'tick' => $chunk->end,
            'last' => $now,
            'lag' => $lag,
            'paused' => (int) $chunk->pause,
            'pauses' => $pauses,
            'size' => $size,
            'done' => (int) $chunk->done,
            'nonce' => $chunk->nonce,
        ],
    );
    return null;
}

/** @return array<string, mixed> the new run */
function first_chunk(PDO $db, Chunk $chunk, string $game, string $player): array
{
    if ($chunk->number !== 0) {
        refuse(400, 'seq');
    }
    $field = playing_field($chunk->head);
    return begin_run($db, $chunk->nonce, $game, $player, $field, $chunk->started);
}

/** A game goes on before the server hears of it, so the time of a pause pays for a lead. */
function rested(float $lag, int $gap): float
{
    return $lag < 0 ? min(0.0, $lag + $gap) : $lag;
}

/**
 * Parts the network held up arrive in a burst and catch up. Only a run that stays behind is refused,
 * or one that is further ahead of the clock than the network can have held it up.
 *
 * @return array{string|null, float} the flaw, and how many milliseconds the run is behind
 */
function pace(Chunk $chunk, int $span, float $lag, int $gap): array
{
    $late = $lag > MAX_LAG_MS && $gap > BURST_MS;
    $lag += $gap - ($span * 1000) / TICKS_PER_SECOND;
    if ($chunk->pause) {
        $lag = min($lag, 0.0);
    }
    $endsLate = $chunk->done && $lag > MAX_LAG_MS;
    $flaw = $late || $endsLate ? 'sen' : null;
    return [$lag < -MAX_LAG_MS ? 'hurtig' : $flaw, $lag];
}

/** @phpstan-assert-if-true int $value */
function is_whole(mixed $value, int $min, int $max): bool
{
    return is_int($value) && $value >= $min && $value <= $max;
}

/** @return array{w: int, h: int, top: int} */
function playing_field(mixed $head): array
{
    if (!is_array($head) || ($head['v'] ?? null) !== SIMULATION_VERSION) {
        refuse(400, 'version');
    }
    $width = $head['w'] ?? null;
    $height = $head['h'] ?? null;
    $top = $head['top'] ?? null;
    if (
        !is_whole($width, 1, LARGEST_SIDE) ||
        !is_whole($height, 1, LARGEST_SIDE) ||
        !is_whole($top, 0, LARGEST_SIDE)
    ) {
        refuse(400, 'input');
    }
    return ['w' => $width, 'h' => $height, 'top' => $top];
}

/** @return list<list<int|string>> */
function checked_events(mixed $events, int $span): array
{
    if (
        $span < 0 ||
        $span > CHUNK_TICKS ||
        !is_array($events) ||
        !array_is_list($events) ||
        count($events) > CHUNK_EVENTS ||
        !array_all($events, is_event(...))
    ) {
        refuse(400, 'input');
    }
    if ($events && array_sum(array_column($events, 0)) >= $span) {
        refuse(400, 'input');
    }
    return $events;
}

function is_event(mixed $event): bool
{
    if (!is_array($event) || !array_is_list($event) || count($event) < 2 || count($event) > 5) {
        return false;
    }
    [$ticks, $kind] = $event;
    return is_whole($ticks, 0, CHUNK_TICKS) &&
        is_string($kind) &&
        preg_match('/^[a-z]$/', $kind) === 1 &&
        array_all(
            array_slice($event, 2),
            fn(mixed $value): bool => is_whole($value, -LARGEST_VALUE, LARGEST_VALUE),
        );
}
