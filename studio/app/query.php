<?php
declare(strict_types=1);

/** @param array<mixed> $values */
function pdo_run(PDO $conn, string $sql, array $values = []): PDOStatement
{
    $statement = $conn->prepare($sql);
    $list = array_is_list($values);
    foreach ($values as $key => $value) {
        $type = match (true) {
            $value === null => PDO::PARAM_NULL,
            is_int($value), is_bool($value) => PDO::PARAM_INT,
            is_string($value) && str_starts_with($value, "\x01") => PDO::PARAM_LOB,
            default => PDO::PARAM_STR,
        };
        $statement->bindValue(
            $list ? $key + 1 : $key,
            is_bool($value) ? (int) $value : $value,
            $type,
        );
    }
    $statement->execute();
    return $statement;
}

/** @param array<mixed> $values */
function placeholders(array $values): string
{
    return implode(', ', array_fill(0, count($values), '?'));
}
