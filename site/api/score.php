<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/boards.php';
require_once __DIR__ . '/lib/name-owners.php';
require_once __DIR__ . '/lib/replay.php';

const GAME_REQUEST_BYTES = 65536;

// A game sends a part again after a failure without a code, and gives up after one with a code.
serve(
    ['GET', 'POST'],
    function (string $method): array {
        if ($method === 'GET') {
            $scores = read_scores();
            $game = known_game($_GET['g'] ?? 'fang');
            return shown_boards(names_database(), $scores, $game);
        }
        $request = read_request(GAME_REQUEST_BYTES);
        $game = known_game($request['game'] ?? 'fang');
        return match ($request['action'] ?? '') {
            'start' => new_run($game),
            'chunk' => record_chunk(read_chunk($request, $game), $game, player_address()),
            'submit' => submit_score($request, $game),
            'plads' => own_places($request, $game),
            'navne' => own_names($request),
            'slip' => release_name($request),
            default => refuse(400, 'input'),
        };
    },
    failure: null,
);

function player_address(): string
{
    return substr(keyed_hash(server_value('REMOTE_ADDR')), 0, 16);
}

/**
 * @param array<mixed> $request
 * @return array<string, mixed>
 */
function submit_score(array $request, string $game): array
{
    $name = name_clean($request['name'] ?? null);
    if ($name === null || name_blocked($name)) {
        refuse(400, 'name');
    }
    [$nonce] = open_run($request['token'] ?? null, $game);
    $key = key_clean($request['kode'] ?? null);
    if ($key === null) {
        refuse(400, 'kode');
    }
    $owner = key_hash($key);
    $names = names_database();
    check_name($names, $name, $owner);
    limited_saves(read_scores()['rl'] ?? [], time());
    $runs = runs_database();
    $slot = replay_slot();
    $score = replayed_score($runs, claim_run($runs, $nonce, $game));
    fclose($slot);
    if ($score < 1) {
        refuse(400, 'nul');
    }
    try {
        $scores = transaction($names, function () use (
            $names,
            $game,
            $name,
            $owner,
            $score,
        ): array {
            claim_name($names, $name, $owner);
            return save_score($names, $game, $name, $score);
        });
    } catch (Throwable $failure) {
        if (!($failure instanceof Refusal) || $failure->status >= 500) {
            release_run($runs, $nonce);
        }
        throw $failure;
    }
    clear_run($runs, $nonce);
    $today = boards($scores[score_key($game)], date('Y-m-d'))['day'];
    return [
        ...shown_boards($names, $scores, $game),
        'rank' => board_place($today, name_fold($name))['rank'] ?? null,
        'score' => $score,
    ];
}

/** @return array<mixed> the new content of scores.json */
function save_score(PDO $names, string $game, string $name, int $score): array
{
    $now = time();
    $entry = ['n' => $name, 's' => $score, 'd' => date('Y-m-d', $now), 't' => $now];
    return change_scores(function (array $scores) use ($names, $game, $entry, $now): array {
        $key = score_key($game);
        $scores += ['e' => [], 'rl' => []];
        $scores[$key] ??= [];
        $scores['rl'] = limited_saves($scores['rl'], $now);
        $scores = expire_names($names, $scores, $now);
        $scores[$key] = with_score($scores[$key], $entry);
        return $scores;
    });
}

/**
 * @param array<string, list<int>> $saves the times of the saves of each address
 * @return array<string, list<int>>
 */
function limited_saves(array $saves, int $now): array
{
    $address = player_address();
    $recent = fn(int $time): bool => $time > $now - SAVES_WINDOW_SECONDS;
    $saves = array_filter(
        array_map(fn(array $times): array => array_values(array_filter($times, $recent)), $saves),
    );
    if (count($saves[$address] ?? []) >= SAVES_PER_ADDRESS) {
        refuse(429, 'rate');
    }
    $saves[$address][] = $now;
    return $saves;
}

/**
 * @param array<mixed> $request
 * @return array{plads: list<array<string, mixed>>}
 */
function own_places(array $request, string $game): array
{
    $list = $request['navne'] ?? null;
    if (!is_array($list) || !array_is_list($list) || !$list || count($list) > NAMES_PER_KEY) {
        refuse(400, 'input');
    }
    $names = [];
    foreach ($list as $given) {
        $name = name_clean($given) ?? refuse(400, 'name');
        $names[name_fold($name)] ??= $name;
    }
    $boards = boards(read_scores()[score_key($game)] ?? [], date('Y-m-d'));
    $places = [];
    foreach ($names as $fold => $name) {
        $places[] = [
            'n' => $name,
            'day' => board_place($boards['day'], (string) $fold),
            'all' => board_place($boards['all'], (string) $fold),
        ];
    }
    return ['plads' => $places];
}

/**
 * @param array<mixed> $request
 * @return array{navne: list<string>}
 */
function own_names(array $request): array
{
    $db = names_database();
    [$owner, $names] = known_key($db, $request['kode'] ?? null);
    $second = key_clean($request['med'] ?? null);
    $other = $second === null ? $owner : key_hash($second);
    if ($other !== $owner) {
        join_names($db, $owner, $other);
        $names = names_of($db, $owner);
    }
    return ['navne' => array_values($names)];
}

/**
 * @param array<mixed> $request
 * @return array{ok: true, navne: list<string>}
 */
function release_name(array $request): array
{
    $db = names_database();
    $name = name_clean($request['navn'] ?? null) ?? refuse(400, 'name');
    [$owner, $names] = known_key($db, $request['kode'] ?? null);
    $fold = name_fold($name);
    if (!isset($names[$fold])) {
        refuse_wrong_key($db);
    }
    $own = fn(array $score): bool => name_fold($score['n']) === $fold;
    change_scores(fn(array $scores): array => scores_without($scores, $own));
    query($db, 'DELETE FROM navne WHERE fold = ? AND kode = ?', [$fold, $owner]);
    unset($names[$fold]);
    return ['ok' => true, 'navne' => array_values($names)];
}
