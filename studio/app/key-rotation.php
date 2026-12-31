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

function sealed_with(int $version): int
{
    $count = 0;
    foreach (SEALED_COLUMNS as $table => [, $columns]) {
        foreach (db_rows(sprintf('SELECT * FROM "%s"', $table)) as $row) {
            foreach ($columns as $column) {
                $blob = (string) $row[$column];
                $count += strlen($blob) > 1 && ord($blob[1]) === $version ? 1 : 0;
            }
        }
    }
    return $count;
}

/** @return list<string> the retired key files of a version, a second one has a suffix */
function retired_key_files(int $version): array
{
    $dir = keys_dir() . '/udgaaet';
    $pattern = '/^master-' . $version . '\.key(\.[0-9a-f]{8})?$/D';
    $names = is_dir($dir) ? preg_grep($pattern, scandir($dir) ?: []) : [];
    return array_values(
        array_map(static fn(string $name): string => $dir . '/' . $name, $names ?: []),
    );
}

/** Writes over the key before the name goes. An SSD or a snapshot can still have the old bytes. */
function destroy_key_file(string $file): void
{
    clearstatcache();
    $size = (int) filesize($file);
    $handle = fopen($file, 'r+b');
    if (
        $handle === false ||
        fwrite($handle, $size > 0 ? random_bytes($size) : '') !== $size ||
        !fflush($handle) ||
        !fsync($handle) ||
        !fclose($handle) ||
        !unlink($file)
    ) {
        throw new RuntimeException(basename($file) . ' cannot be deleted');
    }
}

/** @return array{afvist: 'ibrug'|'mangler'|'forseglet'|null, vaerdier: int} */
function delete_retired_key(int $version): array
{
    return setup_lock(static function () use ($version): array {
        key_sync();
        if ($version === key_version()) {
            return ['afvist' => 'ibrug', 'vaerdier' => 0];
        }
        $files = retired_key_files($version);
        if ($files === []) {
            return ['afvist' => 'mangler', 'vaerdier' => 0];
        }
        return tx(static function () use ($version, $files): array {
            $sealed = sealed_with($version);
            if ($sealed > 0) {
                return ['afvist' => 'forseglet', 'vaerdier' => $sealed];
            }
            array_map('destroy_key_file', $files);
            log_append('noegle', null, ['udgaaet' => $version]);
            return ['afvist' => null, 'vaerdier' => 0];
        });
    });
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
            forget_key_versions();
            forget_master_keys();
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
