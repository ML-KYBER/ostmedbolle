<?php
declare(strict_types=1);

require_once __DIR__ . '/stats.php';
require_once __DIR__ . '/team-keys.php';

const BOXES_PER_SAVE = 200;

/**
 * Puts a new key in place of the team's. Only this device has it afterwards: somebody who has left
 * may still have the old one, so the old one cannot vouch for the new.
 *
 * @param Session $session
 * @param array{hold: string, ed: string, ml: string, aftryk: string, forrige: string} $keys
 * @return 'optaget'|'rev'|null why not
 */
function team_rotate(array $session, int $nr, array $keys): ?string
{
    $self = $session['passkey'];
    $time = now();
    return tx(static function () use ($keys, $nr, $self, $session, $time): ?string {
        $current = db_row('SELECT nr, forrige FROM hold ORDER BY nr DESC LIMIT 1');
        if ($current === null || (int) $current['nr'] !== $nr - 1) {
            return 'rev';
        }
        if ($current['forrige'] !== null) {
            return 'optaget';
        }
        db_run(
            'INSERT INTO hold (nr, ed, ml, medlem, oprettet, forrige) VALUES (?, ?, ?, ?, ?, ?)',
            [
                $nr,
                seal('hold', 'ed', (string) $nr, $keys['ed']),
                seal('hold', 'ml', (string) $nr, $keys['ml']),
                $session['medlem'],
                $time,
                seal('hold', 'forrige', (string) $nr, $keys['forrige']),
            ],
        );
        db_run('UPDATE e2e SET hold = NULL, hold_nr = NULL, aftryk = NULL WHERE passkey <> ?', [
            $self,
        ]);
        db_run('UPDATE e2e SET hold = ?, hold_nr = ?, aftryk = ? WHERE passkey = ?', [
            seal('e2e', 'hold', $self, $keys['hold']),
            $nr,
            seal('e2e', 'aftryk', $self, $keys['aftryk']),
            $self,
        ]);
        db_run('DELETE FROM kandidat');
        log_append('noegle', $session['medlem'], [
            'hold' => $nr,
            'foer' => $nr - 1,
            'passkey' => $self,
        ]);
        return null;
    });
}

/** @return string|null the old key, sealed under the new one, while boxes still lie under it */
function team_key_before(int $nr): ?string
{
    $sealed = db_value('SELECT forrige FROM hold WHERE nr = ?', [$nr]);
    return is_string($sealed) ? open_sealed('hold', 'forrige', (string) $nr, $sealed) : null;
}

/**
 * Called before passkeys are deleted. Whoever held the team's key may have a copy of it.
 *
 * @param 'id'|'medlem' $column
 * @return bool whether the team has to change its key
 */
function team_key_leaves(string $column, string $value): bool
{
    return db_run(
        'UPDATE hold
         SET skift = COALESCE(skift, ?)
         WHERE nr = (SELECT MAX(nr) FROM hold) AND EXISTS (
             SELECT 1 FROM e2e e
             JOIN passkey p ON p.id = e.passkey
             WHERE e.hold_nr = hold.nr AND p.' .
            $column .
            ' = ?
         )',
        [now(), $value],
    )->rowCount() === 1;
}

/**
 * @param 'id'|'medlem' $column
 * @return bool whether nobody would have the team's key once these passkeys are gone
 */
function team_key_would_be_lost(string $column, string $value): bool
{
    $holders = array_column(team_key_holders(), $column);
    return $holders !== [] && array_unique($holders) === [$value];
}

/** @return bool whether somebody who held the team's key has lost their access since it was made */
function team_key_is_exposed(): bool
{
    $since = db_value('SELECT skift FROM hold ORDER BY nr DESC LIMIT 1');
    return $since !== null && $since !== false;
}

/**
 * What still lies under an older key than the team's.
 *
 * @return list<array{slags: string, id: string, boks: string, uid?: string}>
 */
function boxes_left(int $nr): array
{
    $boxes = [];
    foreach (db_rows('SELECT id, boks FROM kladde') as $row) {
        $box = open_sealed('kladde', 'boks', $row['id'], $row['boks']);
        $boxes[] = ['slags' => 'kladde', 'id' => $row['id'], 'boks' => $box];
    }
    foreach (db_rows('SELECT id, uid, note FROM besoeg') as $row) {
        $box = open_sealed('besoeg', 'note', $row['id'], $row['note']);
        $boxes[] = ['slags' => 'note', 'id' => $row['uid'], 'boks' => $box];
    }
    $changes = db_rows(
        "SELECT a.id, a.foer, b.uid
         FROM aendring a
         JOIN besoeg b ON b.id = a.raekke
         WHERE a.tabel = 'besoeg'",
    );
    foreach ($changes as $row) {
        $box = open_sealed('aendring', 'foer', $row['id'], $row['foer'])['note'] ?? null;
        $boxes[] = ['slags' => 'fortryd', 'id' => $row['id'], 'boks' => $box, 'uid' => $row['uid']];
    }
    $conn = stats_db();
    $days = $conn === null ? [] : pdo_run($conn, 'SELECT dag, boks FROM dag')->fetchAll();
    foreach ($days as $row) {
        $boxes[] = ['slags' => 'dag', 'id' => $row['dag'], 'boks' => b64u($row['boks'])];
    }
    return array_values(
        array_filter(
            $boxes,
            static fn(array $box): bool => is_string($box['boks']) &&
                box_key(b64u_decode($box['boks'])) !== $nr,
        ),
    );
}

/** @return list<array{slags: string, id: string|int, foer: string, boks: string}> */
function boxes_read(mixed $list, int $nr): array
{
    if (!is_array($list) || !array_is_list($list) || count($list) > BOXES_PER_SAVE) {
        invalid_field('bokse');
    }
    return array_map(static function (mixed $item) use ($nr): array {
        $kind = $item['slags'] ?? null;
        $id = $item['id'] ?? null;
        $pattern = match ($kind) {
            'kladde', 'note' => '/^[0-9a-f]{32}$/D',
            'fortryd' => '/^[0-9a-f]{16}$/D',
            'dag' => '/^\d{4}-\d{2}-\d{2}$/D',
            'time' => '/^[1-9]\d{0,15}$/D',
            default => invalid_field('bokse'),
        };
        if (is_int($id) !== ($kind === 'time') || !preg_match($pattern, (string) $id)) {
            invalid_field('bokse');
        }
        $box = body_bytes($item['boks'] ?? null, 'bokse', 31, 32768);
        // An hour is sealed to a public key, and has no number of the team's in it.
        if ($box[0] !== "\x01" || ($kind !== 'time' && box_key($box) !== $nr)) {
            invalid_field('bokse');
        }
        $before = body_bytes($item['foer'] ?? null, 'bokse', 32, 32);
        return ['slags' => $kind, 'id' => $id, 'foer' => $before, 'boks' => $box];
    }, $list);
}

/** @param list<array{slags: string, id: string|int, foer: string, boks: string}> $items */
function boxes_message(int $nr, array $items): string
{
    $lines = array_map(
        static fn(array $item): string => implode('.', [
            $item['slags'],
            $item['id'],
            b64u($item['foer']),
            b64u($item['boks']),
        ]),
        $items,
    );
    return 'bmo-studio/v1/bokse|' . $nr . '|' . implode(',', $lines);
}

/**
 * A box only goes in while the old one is still there, so nothing newer is written over.
 *
 * @param list<array{slags: string, id: string|int, foer: string, boks: string}> $items
 * @return int how many went in
 */
function boxes_replace(array $items): int
{
    $conn = stats_db();
    $replace = static function () use ($conn, $items): int {
        $count = 0;
        foreach ($items as ['slags' => $kind, 'id' => $id, 'foer' => $before, 'boks' => $box]) {
            $place = match ($kind) {
                'kladde' => box_of_draft((string) $id),
                'note' => box_of_note((string) $id),
                'fortryd' => box_of_change((string) $id),
                default => $conn === null ? null : box_of_stats($conn, $kind, $id),
            };
            if ($place !== null && hash_equals($before, hash('sha256', $place[0], true))) {
                $place[1]($box);
                $count++;
            }
        }
        return $count;
    };
    return tx($conn === null ? $replace : static fn(): int => stats_tx($conn, $replace));
}

/** @return array{string, Closure(string): void}|null the box, and how to put another in its place */
function box_of_draft(string $id): ?array
{
    $sealed = db_value('SELECT boks FROM kladde WHERE id = ?', [$id]);
    if (!is_string($sealed)) {
        return null;
    }
    $put = static function (string $box) use ($id): void {
        $value = seal('kladde', 'boks', $id, b64u($box));
        db_run('UPDATE kladde SET boks = ? WHERE id = ?', [$value, $id]);
    };
    return [b64u_decode(open_sealed('kladde', 'boks', $id, $sealed)), $put];
}

/** @return array{string, Closure(string): void}|null */
function box_of_note(string $uid): ?array
{
    $row = db_row('SELECT id, note FROM besoeg WHERE uid = ?', [$uid]);
    $note = $row === null ? null : open_sealed('besoeg', 'note', $row['id'], $row['note']);
    if ($row === null || $note === null) {
        return null;
    }
    $put = static function (string $box) use ($row): void {
        $value = seal('besoeg', 'note', $row['id'], b64u($box));
        db_run('UPDATE besoeg SET note = ? WHERE id = ?', [$value, $row['id']]);
    };
    return [b64u_decode($note), $put];
}

/** @return array{string, Closure(string): void}|null */
function box_of_change(string $id): ?array
{
    $sealed = db_value('SELECT foer FROM aendring WHERE id = ?', [$id]);
    $before = is_string($sealed) ? open_sealed('aendring', 'foer', $id, $sealed) : null;
    if (!is_string($before['note'] ?? null)) {
        return null;
    }
    $put = static function (string $box) use ($before, $id): void {
        $value = seal('aendring', 'foer', $id, ['note' => b64u($box)] + $before);
        db_run('UPDATE aendring SET foer = ? WHERE id = ?', [$value, $id]);
    };
    return [b64u_decode($before['note']), $put];
}

/** @return array{string, Closure(string): void}|null */
function box_of_stats(PDO $conn, string $kind, string|int $id): ?array
{
    [$table, $column] = $kind === 'dag' ? ['dag', 'dag'] : ['time', 'id'];
    $where = ' WHERE ' . $column . ' = ?';
    $box = pdo_run($conn, 'SELECT boks FROM ' . $table . $where, [$id])->fetchColumn();
    if (!is_string($box)) {
        return null;
    }
    $put = static function (string $box) use ($conn, $id, $table, $where): void {
        pdo_run($conn, 'UPDATE ' . $table . ' SET boks = ?' . $where, [$box, $id]);
    };
    return [$box, $put];
}

/**
 * Lets go of the old key. The browser says how many boxes it could not open, and has to be right.
 * About the hours only the browser can tell, since they have no number in them.
 *
 * @return 'rev'|null why not
 */
function team_rotation_end(int $nr, int $lost, int $hours, string $member): ?string
{
    return tx(static function () use ($hours, $lost, $member, $nr): ?string {
        if (team_key_before($nr) === null) {
            return null;
        }
        if (count(boxes_left($nr)) !== $lost) {
            return 'rev';
        }
        db_run('UPDATE hold SET forrige = NULL WHERE nr = ?', [$nr]);
        log_append('noegle', $member, [
            'hold' => $nr,
            'omlagt' => true,
            'tabt' => $lost + $hours,
        ]);
        return null;
    });
}
