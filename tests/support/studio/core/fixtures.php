<?php
declare(strict_types=1);

function throws(callable $fn): bool
{
    try {
        $fn();
    } catch (Throwable) {
        return true;
    }
    return false;
}

/** @return array{string, string} the member and the passkey */
function make_member(string $name, ?string $passkey = null): array
{
    $member = random_id();
    $passkey ??= random_id();
    $handle = b64u(random_bytes(16));
    $credential = b64u(random_bytes(16));
    tx(static function () use ($member, $passkey, $handle, $credential, $name): void {
        db_run(
            'INSERT INTO medlem (id, navn, haandtag, haandtag_h, oprettet) VALUES (?, ?, ?, ?, ?)',
            [
                $member,
                seal('medlem', 'navn', $member, $name),
                seal('medlem', 'haandtag', $member, $handle),
                lookup('haandtag', $handle),
                now(),
            ],
        );
        db_run(
            'INSERT INTO passkey (id, medlem, kid_h, kid, pk, alg, enhed, oprettet)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $passkey,
                $member,
                lookup('kid', $credential),
                seal('passkey', 'kid', $passkey, $credential),
                seal('passkey', 'pk', $passkey, b64u(random_bytes(77))),
                -7,
                seal('passkey', 'enhed', $passkey, 'Testenhed'),
                now(),
            ],
        );
    });
    return [$member, $passkey];
}

/**
 * Bytes that are not text become base64, so the rows can be sent as json.
 *
 * @param array<int, Row> $rows
 * @return array<int, Row>
 */
function plain_rows(array $rows): array
{
    return array_map(
        static fn(array $row): array => array_map(
            static fn(mixed $value): mixed => is_string($value) && !preg_match('//u', $value)
                ? ['b64' => b64u($value)]
                : $value,
            $row,
        ),
        $rows,
    );
}

/**
 * What the check says after a change. The log is put back afterwards.
 *
 * @return array{hel: bool, antal: int, brud: int|null}
 */
function tamper_log(callable $change): array
{
    $rows = db_rows('SELECT * FROM logbog ORDER BY nr');
    tx($change);
    $result = log_verify();
    tx(static function () use ($rows): void {
        db_run('DELETE FROM logbog');
        foreach ($rows as $row) {
            db_run(
                'INSERT INTO logbog (nr, tid, medlem, art, tekst, kaede, aaben)
                 VALUES (?, ?, ?, ?, ?, ?, ?)',
                [
                    $row['nr'],
                    $row['tid'],
                    $row['medlem'],
                    $row['art'],
                    $row['tekst'],
                    $row['kaede'],
                    $row['aaben'],
                ],
            );
        }
    });
    return $result;
}

/** @return array<string, array{v: mixed, nv: int}> every sealed value, open, with the key it was sealed with */
function all_sealed(): array
{
    $values = [];
    foreach (SEALED_COLUMNS as $table => [$idColumn, $columns]) {
        foreach (db_rows('SELECT * FROM "' . $table . '"') as $row) {
            foreach ($columns as $column) {
                if ($row[$column] !== null) {
                    $values[$table . '.' . $column . '.' . $row[$idColumn]] = [
                        'v' => open_sealed(
                            $table,
                            $column,
                            (string) $row[$idColumn],
                            $row[$column],
                        ),
                        'nv' => ord($row[$column][1]),
                    ];
                }
            }
        }
    }
    return $values;
}

/** @param array<string, mixed> $values the sealed columns are sealed here */
function insert_row(string $table, string $id, array $values): void
{
    [$idColumn, $sealed] = SEALED_COLUMNS[$table] ?? ['id', []];
    foreach ($values as $column => $value) {
        if (in_array($column, $sealed, true)) {
            $values[$column] = seal($table, $column, $id, $value);
        }
    }
    $values = [$idColumn => $id] + $values;
    db_run(
        sprintf(
            'INSERT INTO "%s" ("%s") VALUES (%s)',
            $table,
            implode('", "', array_keys($values)),
            placeholders($values),
        ),
        array_values($values),
    );
}
