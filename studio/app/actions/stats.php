<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/stats.php';

$holdsKey = static function (array $session): int {
    if (
        (int) db_run('SELECT prf FROM passkey WHERE id = ?', [
            $session['passkey'],
        ])->fetchColumn() !== 1
    ) {
        fail(403, 'laast');
    }
    $current = db_run('SELECT MAX(nr) FROM hold')->fetchColumn();
    $mine = db_run('SELECT hold_nr FROM e2e WHERE passkey = ? AND hold IS NOT NULL', [
        $session['passkey'],
    ])->fetchColumn();
    if ($current === null || $mine === false || (int) $mine !== (int) $current) {
        fail(403, 'laast');
    }
    return (int) $current;
};

$raw = static function (mixed $value, string $field, int $min, int $max): string {
    if (
        !is_string($value) ||
        strlen($value) > intdiv($max * 4 + 2, 3) ||
        preg_match('/^[A-Za-z0-9_-]+$/D', $value) !== 1
    ) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    try {
        $bytes = b64u_decode($value);
    } catch (Throwable) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    if (strlen($bytes) < $min || strlen($bytes) > $max) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    return $bytes;
};

$teamSigned = static function (int $nr, string $message, string $sig): void {
    $team = db_run('SELECT ed FROM hold WHERE nr = ?', [$nr])->fetchColumn();
    $ed = $team === false ? null : open_sealed('hold', 'ed', (string) $nr, $team);
    if (!is_string($ed) || !sodium_crypto_sign_verify_detached($sig, $message, b64u_decode($ed))) {
        fail(422, 'ugyldig', ['felt' => 'sig']);
    }
};

$idList = static function (mixed $ids, string $field): array {
    if (!is_array($ids) || !array_is_list($ids) || count($ids) > STATS_HOURS_PER_LOAD) {
        fail(422, 'ugyldig', ['felt' => $field]);
    }
    foreach ($ids as $id) {
        if (!is_int($id) || $id < 1) {
            fail(422, 'ugyldig', ['felt' => $field]);
        }
    }
    return $ids;
};

$whole = static function (string $name, int $fallback, int $min, int $max): int {
    $text = param($name);
    if ($text === null) {
        return $fallback;
    }
    if (preg_match('/^[0-9]{1,4}$/D', $text) !== 1 || (int) $text < $min || (int) $text > $max) {
        fail(422, 'ugyldig', ['felt' => $name]);
    }
    return (int) $text;
};

return [
    'statistik' => [
        'method' => 'GET',
        'needs' => 'session',
        'limit' => ['statistik', 300, 600],
        'run' => static function (array $body, ?array $session) use ($holdsKey, $whole): array {
            $holdsKey($session);
            $days = $whole('dage', 70, 0, 800);
            $scope = param('timer') ?? 'alle';
            if ($scope !== 'alle' && $scope !== 'i-dag') {
                fail(422, 'ugyldig', ['felt' => 'timer']);
            }
            $now = now();
            $from =
                $days === 0
                    ? stats_oldest_day($now)
                    : date('Y-m-d', (int) strtotime('-' . $days . ' days', $now));
            $out = [
                'tid' => $now,
                'klar' => false,
                'noegle' => null,
                'nu' => ['t' => stats_hour($now), 'taeller' => (object) []],
                'minutter' => [],
                'timer' => [],
                'flere' => false,
                'dage' => [],
                'handlinger' => (object) stats_actions($from),
                'udgivelser' => stats_publishes((int) strtotime($from)),
            ];
            $db = stats_db();
            $pk = stats_seal_closed($db, $now);
            if ($db === null || $pk === null) {
                return $out;
            }
            [$out['nu'], $out['minutter']] = stats_current($db, $now);
            $out['klar'] = true;
            $out['noegle'] = b64u($pk);
            $start = $scope === 'i-dag' ? (int) strtotime('today', $now) : 0;
            $hours = $db->prepare(
                'SELECT id, t, boks FROM time WHERE t >= ? ORDER BY t, id LIMIT ' .
                    (STATS_HOURS_PER_LOAD + 1),
            );
            $hours->execute([$start]);
            foreach ($hours->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $out['timer'][] = [
                    'id' => (int) $row['id'],
                    't' => (int) $row['t'],
                    'boks' => b64u($row['boks']),
                ];
            }
            if (count($out['timer']) > STATS_HOURS_PER_LOAD) {
                array_pop($out['timer']);
                $out['flere'] = true;
            }
            $list = $db->prepare('SELECT dag, rev, boks FROM dag WHERE dag >= ? ORDER BY dag');
            $list->execute([$from]);
            foreach ($list->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $out['dage'][] = [
                    'dag' => $row['dag'],
                    'rev' => (int) $row['rev'],
                    'boks' => b64u($row['boks']),
                ];
            }
            return $out;
        },
    ],
    'statistik-gem' => [
        'method' => 'POST',
        'needs' => 'session',
        'limit' => ['statistik-gem', 120, 600],
        'run' => static function (array $body, ?array $session) use (
            $holdsKey,
            $raw,
            $teamSigned,
            $idList,
        ): array {
            $nr = $holdsKey($session);
            $ids = $idList($body['timer'] ?? null, 'timer');
            $days = $body['dage'] ?? null;
            $sig = $raw(
                $body['sig'] ?? null,
                'sig',
                SODIUM_CRYPTO_SIGN_BYTES,
                SODIUM_CRYPTO_SIGN_BYTES,
            );
            $idText = implode(',', $ids);
            $ids = array_values(array_unique($ids));
            if (!is_array($days) || !array_is_list($days) || $days === [] || count($days) > 40) {
                fail(422, 'ugyldig', ['felt' => 'dage']);
            }
            $now = now();
            $oldest = stats_oldest_day($now);
            $rows = [];
            $signed = [];
            foreach ($days as $day) {
                $name = is_array($day) ? $day['dag'] ?? null : null;
                $rev = is_array($day) ? $day['rev'] ?? null : null;
                if (
                    !is_string($name) ||
                    preg_match('/^\d{4}-\d{2}-\d{2}$/D', $name) !== 1 ||
                    !checkdate(
                        (int) substr($name, 5, 2),
                        (int) substr($name, 8, 2),
                        (int) substr($name, 0, 4),
                    ) ||
                    $name >= date('Y-m-d', $now) ||
                    $name < $oldest ||
                    isset($rows[$name])
                ) {
                    fail(422, 'ugyldig', ['felt' => 'dag']);
                }
                if (!is_int($rev) || $rev < 0) {
                    fail(422, 'ugyldig', ['felt' => 'rev']);
                }
                $box = $raw($day['boks'] ?? null, 'boks', 31, 16384);
                if ($box[0] !== "\x01" || ord($box[1]) !== $nr) {
                    fail(422, 'ugyldig', ['felt' => 'boks']);
                }
                $rows[$name] = [$rev, $box];
                $signed[] = $name . '.' . $rev . '.' . $day['boks'];
            }
            $teamSigned($nr, 'bmo-stat/v1/gem|' . implode(',', $signed) . '|' . $idText, $sig);
            $db = stats_db();
            if ($db === null || stats_key($db) === null) {
                fail(409, 'ingen-noegle');
            }
            $outcome = stats_tx($db, static function () use (
                $db,
                $ids,
                $rows,
                $now,
                $oldest,
            ): string {
                if ($ids !== []) {
                    $marks = implode(',', array_fill(0, count($ids), '?'));
                    $found = $db->prepare('SELECT t FROM time WHERE id IN (' . $marks . ')');
                    $found->execute($ids);
                    $times = $found->fetchAll(PDO::FETCH_COLUMN);
                    if (count($times) !== count($ids)) {
                        return 'optaget';
                    }
                    foreach ($times as $t) {
                        if (!isset($rows[date('Y-m-d', (int) $t)])) {
                            return 'ugyldig';
                        }
                    }
                }
                $current = $db->prepare('SELECT rev FROM dag WHERE dag = ?');
                foreach ($rows as $name => [$rev]) {
                    $current->execute([$name]);
                    $stored = $current->fetchColumn();
                    if (($stored === false ? 0 : (int) $stored) !== $rev) {
                        return 'optaget';
                    }
                }
                $save = $db->prepare(
                    'INSERT INTO dag (dag, boks, rev, aendret) VALUES (?, ?, ?, ?) ON CONFLICT (dag) DO UPDATE SET boks = excluded.boks, rev = excluded.rev, aendret = excluded.aendret',
                );
                foreach ($rows as $name => [$rev, $box]) {
                    $save->bindValue(1, $name);
                    $save->bindValue(2, $box, PDO::PARAM_LOB);
                    $save->bindValue(3, $rev + 1, PDO::PARAM_INT);
                    $save->bindValue(4, $now, PDO::PARAM_INT);
                    $save->execute();
                }
                if ($ids !== []) {
                    $db->prepare(
                        'DELETE FROM time WHERE id IN (' .
                            implode(',', array_fill(0, count($ids), '?')) .
                            ')',
                    )->execute($ids);
                }
                $db->prepare('DELETE FROM dag WHERE dag < ?')->execute([$oldest]);
                return 'ok';
            });
            if ($outcome === 'ugyldig') {
                fail(422, 'ugyldig', ['felt' => 'timer']);
            }
            if ($outcome !== 'ok') {
                fail(409, $outcome);
            }
            return ['dage' => count($rows), 'timer' => count($ids)];
        },
    ],
    'statistik-noegle' => [
        'method' => 'POST',
        'needs' => 'session',
        'limit' => ['statistik-noegle', 20, 600],
        'run' => static function (array $body, ?array $session) use (
            $holdsKey,
            $raw,
            $teamSigned,
            $idList,
        ): array {
            $nr = $holdsKey($session);
            $pk = $raw(
                $body['pk'] ?? null,
                'pk',
                SODIUM_CRYPTO_SCALARMULT_BYTES,
                SODIUM_CRYPTO_SCALARMULT_BYTES,
            );
            $sig = $raw(
                $body['sig'] ?? null,
                'sig',
                SODIUM_CRYPTO_SIGN_BYTES,
                SODIUM_CRYPTO_SIGN_BYTES,
            );
            $keep = array_values(array_unique($idList($body['behold'] ?? [], 'behold')));
            try {
                sodium_crypto_scalarmult(random_bytes(SODIUM_CRYPTO_SCALARMULT_SCALARBYTES), $pk);
            } catch (Throwable) {
                fail(422, 'ugyldig', ['felt' => 'pk']);
            }
            $teamSigned($nr, 'bmo-stat/v1/noegle|' . b64u($pk), $sig);
            $db = stats_db(true);
            $current = stats_key($db);
            if ($current !== null && hash_equals($current, $pk)) {
                return ['sat' => false];
            }
            if ($current !== null) {
                stepup_require();
            }
            $now = now();
            $dropped = stats_tx($db, static function () use ($db, $pk, $now, $current, $keep): int {
                $set = $db->prepare(
                    'INSERT INTO noegle (id, pk, sat) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET pk = excluded.pk, sat = excluded.sat',
                );
                $set->bindValue(1, $pk, PDO::PARAM_LOB);
                $set->bindValue(2, $now, PDO::PARAM_INT);
                $set->execute();
                if ($current === null) {
                    return 0;
                }
                if ($keep === []) {
                    return $db->exec('DELETE FROM time');
                }
                $drop = $db->prepare(
                    'DELETE FROM time WHERE id NOT IN (' .
                        implode(',', array_fill(0, count($keep), '?')) .
                        ')',
                );
                $drop->execute($keep);
                return $drop->rowCount();
            });
            tx(
                static fn() => log_append(
                    'noegle',
                    $session['medlem'],
                    [
                        'statistik' => $current === null ? 'sat' : 'skiftet',
                        'aftryk' => substr(hash('sha256', $pk), 0, 16),
                    ] + ($dropped > 0 ? ['slettet' => $dropped] : []),
                ),
            );
            return ['sat' => true];
        },
    ],
];
