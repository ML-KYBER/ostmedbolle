<?php
declare(strict_types=1);

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/storage.php';

const GAMES = ['fang', 'slange', 'ost', 'vende', 'brud', 'flugt'];
const SCORES_KEPT = 200;
const SCORES_KEPT_TODAY = 3000;

function known_game(mixed $game): string
{
    return is_string($game) && in_array($game, GAMES, true) ? $game : refuse(400, 'input');
}

/** Where a game's scores lie in scores.json. The first game came before there were more. */
function score_key(string $game): string
{
    return $game === 'fang' ? 'e' : "e_$game";
}

/**
 * @param array<mixed> $scores
 * @return list<string>
 */
function score_keys(array $scores): array
{
    $keys = array_map(strval(...), array_keys($scores));
    return array_values(
        array_filter($keys, fn(string $key): bool => $key === 'e' || str_starts_with($key, 'e_')),
    );
}

/** @return array<mixed> the content of scores.json */
function read_scores(): array
{
    $file = data_folder() . '/scores.json';
    if (!is_file($file)) {
        return [];
    }
    $handle = @fopen($file, 'r') ?: refuse(500, 'server');
    flock($handle, LOCK_SH);
    $text = (string) stream_get_contents($handle);
    fclose($handle);
    return decoded_scores($text);
}

/**
 * @param callable(array<mixed>): array<mixed> $change
 * @return array<mixed> the new content
 */
function change_scores(callable $change): array
{
    $handle = @fopen(data_folder() . '/scores.json', 'c+') ?: refuse(500, 'server');
    flock($handle, LOCK_EX);
    $old = (string) stream_get_contents($handle);
    $scores = $change(decoded_scores($old));
    $new = (string) json_encode($scores, JSON_UNESCAPED_UNICODE);
    rewind($handle);
    $written = @fwrite($handle, $new) === strlen($new) && fflush($handle);
    if (!$written) {
        rewind($handle);
        fwrite($handle, $old);
    }
    ftruncate($handle, strlen($written ? $new : $old));
    fclose($handle);
    return $written ? $scores : refuse(500, 'server');
}

/** @return array<mixed> */
function decoded_scores(string $text): array
{
    $scores = $text === '' ? [] : json_decode($text, true);
    return is_array($scores) ? $scores : refuse(500, 'server');
}

/**
 * @param array<mixed> $scores
 * @param callable(Score): bool $drop
 * @return array<mixed>
 */
function scores_without(array $scores, callable $drop): array
{
    foreach (score_keys($scores) as $key) {
        $scores[$key] = array_values(
            array_filter($scores[$key], fn($score): bool => !$drop($score)),
        );
    }
    return $scores;
}

/**
 * @param list<Score> $list
 * @param Score $score
 * @return list<Score>
 */
function with_score(array $list, array $score): array
{
    return kept_scores([...$list, $score], $score['d']);
}

/**
 * @param list<Score> $list
 * @return list<Score> the best of all time, and everything from today
 */
function kept_scores(array $list, string $today): array
{
    usort($list, best_first(...));
    $kept = array_filter(
        $list,
        fn(array $row, int $i): bool => $i < SCORES_KEPT || $row['d'] === $today,
        ARRAY_FILTER_USE_BOTH,
    );
    return array_slice(array_values($kept), 0, SCORES_KEPT_TODAY);
}

function expire_scores(int $now): void
{
    $today = date('Y-m-d', $now);
    $expire = function (array $scores) use ($today): array {
        foreach (score_keys($scores) as $key) {
            $scores[$key] = kept_scores($scores[$key], $today);
        }
        return $scores;
    };
    $scores = read_scores();
    if ($expire($scores) !== $scores) {
        change_scores($expire);
    }
}

/**
 * @param array{s: int, t: int, ...} $a
 * @param array{s: int, t: int, ...} $b
 */
function best_first(array $a, array $b): int
{
    return [$b['s'], $a['t']] <=> [$a['s'], $b['t']];
}
