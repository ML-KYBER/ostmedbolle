<?php
declare(strict_types=1);

/**
 * @param list<string> $columns
 * @return int how many values
 */
function reseal_table(string $table, string $idColumn, array $columns): int
{
    $set = implode('" = ?, "', $columns);
    $update = sprintf('UPDATE "%s" SET "%s" = ? WHERE "%s" = ?', $table, $set, $idColumn);
    $count = 0;
    foreach (db_rows(sprintf('SELECT * FROM "%s"', $table)) as $row) {
        $id = (string) $row[$idColumn];
        $values = [];
        foreach ($columns as $column) {
            $blob = $row[$column];
            if ($blob !== null) {
                $blob = seal($table, $column, $id, open_sealed($table, $column, $id, $blob));
                $count++;
            }
            $values[] = $blob;
        }
        db_run($update, [...$values, $row[$idColumn]]);
    }
    return $count;
}

/** The lookups are hashed with a key too, so they are made again. */
function rehash_lookups(): void
{
    foreach (SEALED_LOOKUPS as [$table, $hashColumn, $source, $purpose]) {
        $rows = db_rows(sprintf('SELECT id, "%s" AS v FROM "%s"', $source, $table));
        $update = sprintf('UPDATE "%s" SET "%s" = ? WHERE id = ?', $table, $hashColumn);
        foreach ($rows as $row) {
            $value = open_sealed($table, $source, $row['id'], $row['v']);
            if (!is_string($value)) {
                throw new RuntimeException('opslag');
            }
            db_run($update, [lookup($purpose, $value), $row['id']]);
        }
    }
}

/** Lets a test pull the plug between two steps. */
function rotation_step(string $step): void
{
    if (is_cli_test() && getenv('STUDIO_TEST_STOP') === $step) {
        if (function_exists('posix_kill')) {
            posix_kill((int) getmypid(), 9);
        }
        exit(9);
    }
}

/** @return list<string> the key files that were moved away */
function retire_keys(int $current): array
{
    $dir = keys_dir() . '/udgaaet';
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('the folder for retired keys cannot be made');
    }
    chmod($dir, 0700);
    $moved = [];
    foreach (array_keys(read_master_keys()) as $version) {
        if ($version === $current) {
            continue;
        }
        $name = 'master-' . $version . '.key';
        $target = $dir . '/' . $name;
        if (file_exists($target)) {
            $target .= '.' . bin2hex(random_bytes(4));
        }
        if (!rename(keys_dir() . '/' . $name, $target)) {
            throw new RuntimeException($name . ' cannot be moved to the retired keys');
        }
        $moved[] = $name;
    }
    return $moved;
}

/**
 * The new key gets its real name as the last thing in the transaction. Whenever the run stops,
 * the database and the key it needs are both there.
 *
 * @return array{version: int, vaerdier: int, udgaaet: list<string>}
 */
function rotate_master_key(): array
{
    return setup_lock(static function (): array {
        key_sync();
        rotation_step('locked');
        $old = key_version();
        foreach (glob(keys_dir() . '/master-*.key.ny') ?: [] as $stale) {
            unlink($stale);
        }
        $new = max($old, key_newest()) + 1;
        if ($new > 255) {
            throw new RuntimeException('the master key has used all of its 255 versions');
        }
        $final = keys_dir() . '/master-' . $new . '.key';
        $pending = $final . '.ny';
        $key = random_bytes(32);
        write_key_file($pending, $key);
        rotation_step('key-written');
        try {
            $count = tx(static function () use ($old, $new, $key, $pending, $final): int {
                if (key_version() !== $old || !log_verify()['hel']) {
                    throw new RuntimeException('logbog');
                }
                $count = reseal_with($old, $new, $key);
                rotation_step('resealed');
                if (!rename($pending, $final)) {
                    throw new RuntimeException('the new key file cannot get its real name');
                }
                rotation_step('renamed');
                return $count;
            });
        } catch (Throwable $error) {
            if (is_file($pending)) {
                unlink($pending);
            }
            throw $error;
        } finally {
            key_previous(0);
            key_slot(0);
            master_keys([]);
        }
        rotation_step('committed');
        return ['version' => $new, 'vaerdier' => $count, 'udgaaet' => retire_keys($new)];
    });
}

/**
 * Everything that is bound to the old key and cannot be sealed again is deleted: sessions,
 * challenges, open invitations and the limits.
 *
 * @param int<1, 255> $old
 * @param int<1, 255> $new
 */
function reseal_with(int $old, int $new, string $key): int
{
    $keys = master_keys();
    $keys[$new] = $key;
    ksort($keys);
    master_keys($keys);
    key_previous($old);
    key_slot($new);
    db_run('DELETE FROM udfordring');
    db_run('DELETE FROM session');
    db_run('DELETE FROM invitation WHERE brugt IS NULL');
    db_run('DELETE FROM forsoeg');
    $count = 0;
    foreach (SEALED_COLUMNS as $table => [$idColumn, $columns]) {
        if ($table !== 'logbog') {
            $count += reseal_table($table, $idColumn, $columns);
        }
    }
    rehash_lookups();
    log_rechain();
    log_append('noegle', null, ['version' => $new, 'foer' => $old]);
    return $count;
}
