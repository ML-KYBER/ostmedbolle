<?php
declare(strict_types=1);

const DRAFTS_PER_MEMBER = 100;

/** @return list<Row> what was written last comes first */
function draft_list(): array
{
    $rows = db_rows('SELECT id, medlem, boks, rev, aendret FROM kladde ORDER BY aendret DESC, id');
    return array_map(
        static fn(array $row): array => [
            'id' => $row['id'],
            'rev' => (int) $row['rev'],
            'aendret' => (int) $row['aendret'],
            'medlem' => $row['medlem'],
            'boks' => open_sealed('kladde', 'boks', $row['id'], $row['boks']),
        ],
        array_values($rows),
    );
}

/**
 * The team's key can have been changed since the box was read, so its number is looked at again.
 *
 * @param Session $session
 * @return int|'fuld'|'laast'|'mangler'|'optaget'|'rev'|'trin' the new revision, or why not
 */
function draft_save(string $id, int $rev, string $box, array $session): int|string
{
    $time = now();
    return tx(static function () use ($id, $rev, $box, $session, $time): int|string {
        if (box_key($box) !== team_key_now()) {
            return 'laast';
        }
        if (db_exists('SELECT 1 FROM besoeg WHERE uid = ?', [$id])) {
            return 'optaget';
        }
        $current = db_row('SELECT rev, medlem FROM kladde WHERE id = ?', [$id]);
        if ($rev === 0) {
            return $current === null ? draft_create($id, $box, $session['medlem'], $time) : 'rev';
        }
        if ($current === null) {
            return 'mangler';
        }
        if ((int) $current['rev'] !== $rev) {
            return 'rev';
        }
        $isOwn = $current['medlem'] === $session['medlem'];
        if (!$isOwn && !stepup_covers($session, STEPUP_CONTENT)) {
            return 'trin';
        }
        db_run('UPDATE kladde SET boks = ?, rev = ?, aendret = ? WHERE id = ? AND rev = ?', [
            seal('kladde', 'boks', $id, b64u($box)),
            $rev + 1,
            $time,
            $id,
            $rev,
        ]);
        return $rev + 1;
    });
}

/** @return 1|'fuld' */
function draft_create(string $id, string $box, string $member, int $time): int|string
{
    if (db_int('SELECT COUNT(*) FROM kladde WHERE medlem = ?', [$member]) >= DRAFTS_PER_MEMBER) {
        return 'fuld';
    }
    db_run('INSERT INTO kladde (id, medlem, boks, rev, aendret) VALUES (?, ?, ?, 1, ?)', [
        $id,
        $member,
        seal('kladde', 'boks', $id, b64u($box)),
        $time,
    ]);
    return 1;
}

/** The place lies sealed in the draft itself, so the log says whose it was. */
function draft_delete(string $id, string $member): void
{
    $owner = db_value('SELECT medlem FROM kladde WHERE id = ?', [$id]);
    if (!is_string($owner)) {
        return;
    }
    db_run('DELETE FROM kladde WHERE id = ?', [$id]);
    log_append('slet', $member, [
        'tabel' => 'kladde',
        'raekke' => $id,
        'navn' => $owner === $member ? 'en kladde' : 'en kladde fra ' . member_names()[$owner],
    ]);
}
