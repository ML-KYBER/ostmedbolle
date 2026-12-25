<?php
declare(strict_types=1);

require_once __DIR__ . '/name-owners.php';
require_once __DIR__ . '/score-list.php';

const SCORES_SHOWN = 10;

/**
 * @param list<Score> $list
 * @return array{day: list<BoardRow>, all: list<BoardRow>}
 */
function boards(array $list, string $today): array
{
    usort($list, best_first(...));
    $day = [];
    $all = [];
    foreach ($list as $score) {
        $fold = name_fold($score['n']);
        $row = ['n' => $score['n'], 's' => $score['s'], 'f' => $fold];
        $all[$fold] ??= $row;
        if ($score['d'] === $today) {
            $day[$fold] ??= $row;
        }
    }
    return ['day' => array_values($day), 'all' => array_values($all)];
}

/**
 * @param list<BoardRow> $board
 * @return array{rank: int, s: int}|null
 */
function board_place(array $board, string $fold): ?array
{
    $index = array_find_key($board, fn(array $row): bool => $row['f'] === $fold);
    return $index === null ? null : ['rank' => $index + 1, 's' => $board[$index]['s']];
}

/**
 * @param array<mixed> $scores
 * @return array{day: list<array{n: string, s: int}>, all: list<array{n: string, s: int}>}
 */
function shown_boards(PDO $names, array $scores, string $game): array
{
    $boards = boards($scores[score_key($game)] ?? [], date('Y-m-d'));
    return [
        'day' => board_top($names, $boards['day']),
        'all' => board_top($names, $boards['all']),
    ];
}

/**
 * @param list<BoardRow> $board
 * @return list<array{n: string, s: int}>
 */
function board_top(PDO $names, array $board): array
{
    $top = array_slice($board, 0, SCORES_SHOWN);
    $written = owned_names($names, array_column($top, 'f'));
    return array_map(
        fn(array $row): array => ['n' => $written[$row['f']] ?? $row['n'], 's' => $row['s']],
        $top,
    );
}
