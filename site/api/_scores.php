<?php
declare(strict_types=1);

function boards(array $entries, string $today): array
{
    usort($entries, fn($a, $b) => [$b['s'], $a['t']] <=> [$a['s'], $b['t']]);
    $day = [];
    $all = [];
    foreach ($entries as $r) {
        $f = name_fold($r['n']);
        $all[$f] ??= ['n' => $r['n'], 's' => $r['s'], 'f' => $f];
        if ($r['d'] === $today) {
            $day[$f] ??= ['n' => $r['n'], 's' => $r['s'], 'f' => $f];
        }
    }
    return [array_values($day), array_values($all)];
}

function board_top(PDO $db, array $rows): array
{
    $rows = array_slice($rows, 0, 10);
    $labels = names_labels($db, array_column($rows, 'f'));
    return array_map(fn($r) => ['n' => $labels[$r['f']] ?? $r['n'], 's' => $r['s']], $rows);
}

function score_lists(array $db): array
{
    return array_values(
        array_filter(array_keys($db), fn($k) => $k === 'e' || str_starts_with((string) $k, 'e_')),
    );
}

function scores_without(array $db, callable $drop): array
{
    foreach (score_lists($db) as $k) {
        $db[$k] = array_values(array_filter($db[$k], fn($r) => !$drop($r)));
    }
    return $db;
}

function scores_rewrite(callable $edit): bool
{
    $h = fopen(data_dir() . '/scores.json', 'c+');
    if (!$h) {
        return false;
    }
    flock($h, LOCK_EX);
    $old = (string) stream_get_contents($h);
    $db = $old === '' ? [] : json_decode($old, true);
    if (!is_array($db)) {
        fclose($h);
        return false;
    }
    $new = json_encode($edit($db), JSON_UNESCAPED_UNICODE);
    rewind($h);
    if (@fwrite($h, $new) !== strlen($new) || !fflush($h)) {
        rewind($h);
        fwrite($h, $old);
        ftruncate($h, strlen($old));
        fclose($h);
        return false;
    }
    ftruncate($h, strlen($new));
    fclose($h);
    return true;
}

function scores_read(): ?array
{
    $h = @fopen(data_dir() . '/scores.json', 'r');
    if (!$h) {
        return [];
    }
    flock($h, LOCK_SH);
    $text = (string) stream_get_contents($h);
    fclose($h);
    $db = $text === '' ? [] : json_decode($text, true);
    return is_array($db) ? $db : null;
}

function places_action(array $in, string $game): never
{
    $list = $in['navne'] ?? null;
    if (
        !is_array($list) ||
        !array_is_list($list) ||
        count($list) < 1 ||
        count($list) > NAME_LIMIT
    ) {
        reply(400, ['error' => 'input']);
    }
    $own = [];
    foreach ($list as $n) {
        $n = name_clean($n);
        if ($n === null) {
            reply(400, ['error' => 'name']);
        }
        $own[name_fold($n)] ??= $n;
    }
    $scores = scores_read();
    if ($scores === null) {
        reply(500, ['error' => 'server']);
    }
    [$day, $all] = boards($scores[$game === 'fang' ? 'e' : 'e_' . $game] ?? [], date('Y-m-d'));
    $place = function (array $rows, string $f): ?array {
        foreach ($rows as $i => $r) {
            if ($r['f'] === $f) {
                return ['rank' => $i + 1, 's' => $r['s']];
            }
        }
        return null;
    };
    $out = [];
    foreach ($own as $f => $n) {
        $out[] = [
            'n' => $n,
            'day' => $place($day, (string) $f),
            'all' => $place($all, (string) $f),
        ];
    }
    reply(200, ['plads' => $out]);
}
