<?php
declare(strict_types=1);

$quote = static fn (string $name): string => '"' . $name . '"';

$reseal = static function () use ($quote): int {
    $count = 0;
    foreach (SEALED_COLUMNS as $table => [$idColumn, $columns]) {
        if ($table === 'logbog') {
            continue;
        }
        $select = 'SELECT ' . $quote($idColumn) . ' AS raekke_id, ' . implode(', ', array_map($quote, $columns)) . ' FROM ' . $quote($table);
        $update = 'UPDATE ' . $quote($table) . ' SET ' . implode(', ', array_map(static fn (string $column): string => $quote($column) . ' = ?', $columns)) . ' WHERE ' . $quote($idColumn) . ' = ?';
        foreach (db_run($select)->fetchAll() as $row) {
            $id = (string) $row['raekke_id'];
            $values = [];
            foreach ($columns as $column) {
                $blob = $row[$column];
                $values[] = $blob === null ? null : seal($table, $column, $id, open_sealed($table, $column, $id, $blob));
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
        foreach (db_run('SELECT id, ' . $quote($source) . ' AS kilde FROM ' . $quote($table))->fetchAll() as $row) {
            $value = open_sealed($table, $source, $row['id'], $row['kilde']);
            if (!is_string($value)) {
                throw new RuntimeException('opslag');
            }
            db_run($update, [lookup($purpose, $value), $row['id']]);
        }
    }
};

$rotate = static function () use ($reseal, $rehash): array {
    return setup_lock(static function () use ($reseal, $rehash): array {
        db();
        $old = key_version();
        if ($old >= 255) {
            throw new RuntimeException('noegle');
        }
        $new = $old + 1;
        $final = keys_dir() . '/master-' . $new . '.key';
        $pending = $final . '.ny';
        if (file_exists($final) || file_exists($pending)) {
            throw new RuntimeException('noegle');
        }
        $key = random_bytes(32);
        write_key_file($pending, $key);
        $keys = master_keys();
        $keys[$new] = $key;
        try {
            $count = tx(static function () use ($keys, $old, $new, $pending, $final, $reseal, $rehash): int {
                if (!log_verify()['hel']) {
                    throw new RuntimeException('logbog');
                }
                master_keys($keys);
                db_run('DELETE FROM udfordring');
                db_run('DELETE FROM session');
                db_run('DELETE FROM invitation WHERE brugt IS NULL');
                db_run('DELETE FROM forsoeg');
                $count = $reseal();
                $rehash();
                log_rechain();
                log_append('noegle', null, ['version' => $new, 'foer' => $old]);
                if (!rename($pending, $final)) {
                    throw new RuntimeException('noegle');
                }
                return $count;
            });
        } catch (Throwable $error) {
            master_keys([]);
            if (is_file($final)) {
                unlink($final);
            }
            if (is_file($pending)) {
                unlink($pending);
            }
            throw $error;
        }
        return ['version' => $new, 'foer' => $old, 'vaerdier' => $count];
    });
};

return [
    'noegler vis' => [
        'help' => 'Viser nøglefilerne, og hvilken der er i brug',
        'run' => static function (array $args): int {
            $current = key_version();
            foreach (array_keys(master_keys()) as $version) {
                $file = keys_dir() . '/master-' . $version . '.key';
                echo 'Nøgle ' . $version . '  ' . basename($file) . '  lavet ' . date('Y-m-d H:i', (int) filemtime($file)) . ($version === $current ? '  i brug' : '') . "\n";
            }
            return 0;
        },
    ],
    'noegler roter' => [
        'help' => 'Laver en ny hovednøgle og forsegler alt igen. Alle skal logge ind igen',
        'run' => static function (array $args) use ($rotate): int {
            $result = $rotate();
            echo 'Ny nøgle i brug: nøgle ' . $result['version'] . '. ' . $result['vaerdier'] . " værdier er forseglet igen.\n";
            echo "Alle er logget ud og skal logge ind igen.\n";
            $old = array_map(static fn (int $version): string => 'master-' . $version . '.key', array_slice(array_keys(master_keys()), 0, -1));
            echo 'De gamle nøglefiler ligger stadig i noegler/: ' . implode(', ', $old) . ".\n";
            return 0;
        },
    ],
];
