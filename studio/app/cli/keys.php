<?php
declare(strict_types=1);

$quote = static fn(string $name): string => '"' . $name . '"';

$reseal = static function () use ($quote): int {
    $count = 0;
    foreach (SEALED_COLUMNS as $table => [$idColumn, $columns]) {
        if ($table === 'logbog') {
            continue;
        }
        $select =
            'SELECT ' .
            $quote($idColumn) .
            ' AS raekke_id, ' .
            implode(', ', array_map($quote, $columns)) .
            ' FROM ' .
            $quote($table);
        $update =
            'UPDATE ' .
            $quote($table) .
            ' SET ' .
            implode(
                ', ',
                array_map(static fn(string $column): string => $quote($column) . ' = ?', $columns),
            ) .
            ' WHERE ' .
            $quote($idColumn) .
            ' = ?';
        foreach (db_run($select)->fetchAll() as $row) {
            $id = (string) $row['raekke_id'];
            $values = [];
            foreach ($columns as $column) {
                $blob = $row[$column];
                $values[] =
                    $blob === null
                        ? null
                        : seal($table, $column, $id, open_sealed($table, $column, $id, $blob));
                $count += $blob === null ? 0 : 1;
            }
            db_run($update, [...$values, $row['raekke_id']]);
        }
    }
    return $count;
};

$rehash = static function () use ($quote): void {
    foreach (SEALED_LOOKUPS as [$table, $hashColumn, $source, $purpose]) {
        $update = 'UPDATE ' . $quote($table) . ' SET ' . $quote($hashColumn) . ' = ? WHERE id = ?';
        foreach (
            db_run('SELECT id, ' . $quote($source) . ' AS kilde FROM ' . $quote($table))->fetchAll()
            as $row
        ) {
            $value = open_sealed($table, $source, $row['id'], $row['kilde']);
            if (!is_string($value)) {
                throw new RuntimeException('opslag');
            }
            db_run($update, [lookup($purpose, $value), $row['id']]);
        }
    }
};

$stop = static function (string $step): void {
    if (is_cli_test() && getenv('STUDIO_TEST_STOP') === $step) {
        if (function_exists('posix_kill')) {
            posix_kill(getmypid(), 9);
        }
        exit(9);
    }
};

$retire = static function (int $current): array {
    $dir = keys_dir() . '/udgaaet';
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('noegle');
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
            throw new RuntimeException('noegle');
        }
        $moved[] = $name;
    }
    return $moved;
};

$rotate = static function () use ($reseal, $rehash, $stop, $retire): array {
    return setup_lock(static function () use ($reseal, $rehash, $stop, $retire): array {
        key_sync();
        $stop('locked');
        $old = key_version();
        foreach (glob(keys_dir() . '/master-*.key.ny') ?: [] as $stale) {
            unlink($stale);
        }
        $new = max($old, key_newest()) + 1;
        if ($new > 255) {
            throw new RuntimeException('noegle');
        }
        $final = keys_dir() . '/master-' . $new . '.key';
        $pending = $final . '.ny';
        $key = random_bytes(32);
        write_key_file($pending, $key);
        $stop('key-written');
        try {
            $count = tx(static function () use (
                $old,
                $new,
                $key,
                $pending,
                $final,
                $reseal,
                $rehash,
                $stop,
            ): int {
                if (key_version() !== $old || !log_verify()['hel']) {
                    throw new RuntimeException('logbog');
                }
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
                $count = $reseal();
                $rehash();
                log_rechain();
                log_append('noegle', null, ['version' => $new, 'foer' => $old]);
                $stop('resealed');
                if (!rename($pending, $final)) {
                    throw new RuntimeException('noegle');
                }
                $stop('renamed');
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
        $stop('committed');
        return [
            'version' => $new,
            'foer' => $old,
            'vaerdier' => $count,
            'udgaaet' => $retire($new),
        ];
    });
};

$stamp = static fn(string $file): string => date('Y-m-d H:i', (int) filemtime($file));

return [
    'noegler vis' => [
        'help' => 'Viser nøglefilerne, og hvilken der er i brug',
        'run' => static function (array $args) use ($stamp): int {
            $current = key_version();
            foreach (array_keys(master_keys()) as $version) {
                $file = keys_dir() . '/master-' . $version . '.key';
                echo 'Nøgle ' .
                    $version .
                    '  ' .
                    basename($file) .
                    '  lavet ' .
                    $stamp($file) .
                    ($version === $current ? '  i brug' : '  ikke i brug') .
                    "\n";
            }
            foreach (glob(keys_dir() . '/udgaaet/master-*.key*') ?: [] as $file) {
                $version = (int) substr(basename($file), 7);
                echo 'Nøgle ' .
                    $version .
                    '  ' .
                    basename($file) .
                    '  lavet ' .
                    $stamp($file) .
                    "  udgået, ligger i noegler/udgaaet/\n";
            }
            return 0;
        },
    ],
    'noegler roter' => [
        'help' => 'Laver en ny hovednøgle og forsegler alt igen. Alle skal logge ind igen',
        'run' => static function (array $args) use ($rotate): int {
            $result = $rotate();
            echo 'Ny nøgle i brug: nøgle ' .
                $result['version'] .
                '. ' .
                $result['vaerdier'] .
                " værdier er forseglet igen.\n";
            echo "Alle er logget ud og skal logge ind igen.\n";
            if ($result['udgaaet'] !== []) {
                echo 'De gamle nøglefiler ligger nu i noegler/udgaaet/: ' .
                    implode(', ', $result['udgaaet']) .
                    ".\n";
                echo "Studio bruger dem ikke mere, men en backup fra før skiftet kan kun åbnes med dem.\n";
            }
            return 0;
        },
    ],
];
