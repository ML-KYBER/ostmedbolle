<?php
declare(strict_types=1);

const LOG_VIEW_FIELDS = [
    'navn',
    'ny',
    'tabel',
    'grund',
    'loft',
    'nr',
    'antal',
    'steder',
    'besoeg',
    'igen',
    'enhed',
    'version',
    'foer',
    'udgaaet',
    'handling',
    'hold',
    'omlagt',
    'tabt',
    'retur',
    'aftryk',
    'stoerrelse',
    'statistik',
    'slettet',
    'invitationer',
    'passkeys',
    'sessioner',
];

/**
 * @param array<string, mixed>|null $detail
 * @return array<string, mixed>|null
 */
function log_view_detail(?array $detail): ?array
{
    if ($detail === null) {
        return null;
    }
    $shown = [];
    foreach (LOG_VIEW_FIELDS as $field) {
        $value = $detail[$field] ?? null;
        if (is_int($value) || is_bool($value) || (is_string($value) && mb_strlen($value) <= 80)) {
            $shown[$field] = $value;
        }
    }
    if (isset($detail['noegle'])) {
        $shown['noegle'] = true;
    }
    return $shown;
}

/** @return array<string, string|null> by member */
function log_view_names(): array
{
    $names = [];
    foreach (db_rows('SELECT id, navn FROM medlem') as $row) {
        try {
            $names[$row['id']] = open_sealed('medlem', 'navn', $row['id'], $row['navn']);
        } catch (Throwable) {
            $names[$row['id']] = null;
        }
    }
    return $names;
}

/** @return list<string> */
function log_view_kinds(?string $text): array
{
    if ($text === null || $text === '') {
        return [];
    }
    $kinds = explode(',', $text);
    foreach ($kinds as $kind) {
        if (!in_array($kind, LOG_KINDS, true)) {
            fail(422, 'ugyldig', ['felt' => 'art']);
        }
    }
    return array_values(array_unique($kinds));
}

/**
 * @param list<string> $kinds
 * @return list<array<string, mixed>>
 */
function log_view_page(?int $before, int $count, array $kinds): array
{
    $where = [];
    $params = [];
    if ($before !== null) {
        $where[] = 'nr < ?';
        $params[] = $before;
    }
    if ($kinds !== []) {
        $where[] = 'art IN (' . placeholders($kinds) . ')';
        array_push($params, ...$kinds);
    }
    $params[] = $count;
    $rows = db_rows(
        'SELECT nr, tid, medlem, art, tekst, kaede FROM logbog' .
            ($where === [] ? '' : ' WHERE ' . implode(' AND ', $where)) .
            ' ORDER BY nr DESC LIMIT ?',
        $params,
    );
    $names = log_view_names();
    $lines = [];
    foreach ($rows as $row) {
        $lines[] = [
            'nr' => (int) $row['nr'],
            'tid' => (int) $row['tid'],
            'navn' => $row['medlem'] === null ? null : $names[$row['medlem']] ?? null,
            'art' => $row['art'],
            'tekst' => log_view_detail(log_detail($row)),
            'kaede' => substr((string) $row['kaede'], 0, 12),
        ];
    }
    return $lines;
}
