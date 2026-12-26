<?php
declare(strict_types=1);

require_once __DIR__ . '/security-rows.php';

const SECURITY_SAMPLE = 20;

/** @return list<array{table: string, id: string, column: string, count: int}> */
function security_filled_columns(): array
{
    $filled = [];
    foreach (SEALED_COLUMNS as $table => [$id, $columns]) {
        foreach ($columns as $column) {
            $count = db_int(
                sprintf('SELECT COUNT(*) FROM "%s" WHERE "%s" IS NOT NULL', $table, $column),
            );
            if ($count > 0) {
                $filled[] = [
                    'table' => $table,
                    'id' => $id,
                    'column' => $column,
                    'count' => $count,
                ];
            }
        }
    }
    return $filled;
}

/** @return list<int> all of them, or some at random when there are many */
function security_sample(int $total): array
{
    if ($total === 0) {
        return [];
    }
    if ($total <= SECURITY_SAMPLE) {
        return range(0, $total - 1);
    }
    $picked = [];
    while (count($picked) < SECURITY_SAMPLE) {
        $picked[random_int(0, $total - 1)] = true;
    }
    return array_keys($picked);
}

/** @param list<array{table: string, id: string, column: string, count: int}> $filled */
function security_opens(array $filled, int $index): bool
{
    foreach ($filled as ['table' => $table, 'id' => $id, 'column' => $column, 'count' => $count]) {
        if ($index >= $count) {
            $index -= $count;
            continue;
        }
        $row = db_row(
            sprintf(
                'SELECT "%s" AS i, "%s" AS v
                 FROM "%s"
                 WHERE "%s" IS NOT NULL
                 ORDER BY rowid
                 LIMIT 1 OFFSET ?',
                $id,
                $column,
                $table,
                $column,
            ),
            [$index],
        );
        try {
            open_sealed($table, $column, (string) ($row['i'] ?? ''), $row['v'] ?? null);
        } catch (Throwable) {
            return false;
        }
        return true;
    }
    return true;
}

function security_seals(): bool
{
    $value = ['bolle' => 1.5];
    try {
        return open_sealed('selvtest', 'v', '1', seal('selvtest', 'v', '1', $value)) === $value;
    } catch (Throwable) {
        return false;
    }
}

/** @return Row */
function security_data(): array
{
    $filled = security_filled_columns();
    $total = array_sum(array_column($filled, 'count'));
    $sample = security_sample($total);
    $failed = 0;
    foreach ($sample as $index) {
        $failed += security_opens($filled, $index) ? 0 : 1;
    }
    if ($failed > 0) {
        return security_row(
            'data',
            false,
            security_count($failed, 'værdi', 'værdier') .
                ' af ' .
                count($sample) .
                ' kunne ikke åbnes',
        );
    }
    if (!security_seals()) {
        return security_row('data', false, 'Forsegling og åbning af en prøveværdi virker ikke');
    }
    $version = key_version();
    $made = @filemtime(keys_dir() . '/master-' . $version . '.key');
    $from = $made === false ? '' : ' fra ' . security_day($made);
    $opened =
        $total <= SECURITY_SAMPLE
            ? 'alle ' . count($sample) . ' værdier åbnede'
            : count($sample) . ' stikprøver åbnede';
    return security_row('data', true, ucfirst($opened) . ', nøgle version ' . $version . $from);
}
