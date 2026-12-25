<?php
declare(strict_types=1);

$cleanName = static function (array $args): ?string {
    $name = preg_replace('/\s+/u', ' ', trim(implode(' ', $args)));
    if (
        !is_string($name) ||
        !preg_match('/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .\'-]{0,39}$/uD', $name)
    ) {
        return null;
    }
    return $name;
};

$fold = static fn(string $text): string => function_exists('mb_strtolower')
    ? mb_strtolower($text, 'UTF-8')
    : strtolower($text);

$members = static function (): array {
    $list = [];
    foreach (
        db_run(
            'SELECT id, navn, oprettet FROM medlem WHERE fjernet IS NULL ORDER BY oprettet, id',
        )->fetchAll()
        as $row
    ) {
        $list[] = [
            'id' => $row['id'],
            'navn' => open_sealed('medlem', 'navn', $row['id'], $row['navn']),
            'oprettet' => $row['oprettet'],
        ];
    }
    return $list;
};

$named = static fn(string $name): array => array_values(
    array_filter(
        $members(),
        static fn(array $member): bool => $fold($member['navn']) === $fold($name),
    ),
);

$passkeys = static function (string $member): array {
    $list = [];
    foreach (
        db_run(
            'SELECT id, enhed, prf, synk, oprettet, brugt FROM passkey WHERE medlem = ? ORDER BY oprettet, id',
            [$member],
        )->fetchAll()
        as $row
    ) {
        $list[] = $row + ['navn' => open_sealed('passkey', 'enhed', $row['id'], $row['enhed'])];
    }
    return $list;
};

$waiting = static function (): array {
    $list = [];
    foreach (
        db_run(
            'SELECT id, navn, medlem, udloeber FROM invitation WHERE brugt IS NULL AND udloeber > ? ORDER BY udloeber, id',
            [now()],
        )->fetchAll()
        as $row
    ) {
        $list[] = [
            'id' => $row['id'],
            'navn' => open_sealed('invitation', 'navn', $row['id'], $row['navn']),
            'medlem' => $row['medlem'],
            'udloeber' => $row['udloeber'],
        ];
    }
    return $list;
};

$invite = static function (string $name, ?string $member, array $replace): void {
    $code = b64u(random_bytes(32));
    $id = random_id();
    $time = now();
    tx(static function () use ($code, $id, $time, $name, $member, $replace): void {
        db_run('DELETE FROM invitation WHERE brugt IS NULL AND udloeber <= ?', [$time]);
        foreach ($replace as $old) {
            db_run('DELETE FROM invitation WHERE id = ? AND brugt IS NULL', [$old]);
        }
        db_run(
            'INSERT INTO invitation (id, kode_h, navn, medlem, udloeber) VALUES (?, ?, ?, ?, ?)',
            [
                $id,
                lookup('kode', $code),
                seal('invitation', 'navn', $id, $name),
                $member,
                $time + 86400,
            ],
        );
        log_append('invit', null, ['navn' => $name, 'enhed' => $member !== null]);
    });
    echo 'Invitation til ' . $name . ":\n" . config('origin') . '/#invit=' . $code . "\n";
    echo 'Linket virker én gang og udløber om 24 timer. Send det kun til ' . $name . ".\n";
};

$stamp = static fn(?int $time): string => $time === null ? 'aldrig' : date('Y-m-d H:i', $time);

$usage = static function (string $line): int {
    echo 'Brug: ' . $line . "\n";
    return 2;
};

return [
    'inviter' => [
        'help' => 'Inviterer et nyt medlem: inviter "Navn"',
        'run' => static function (array $args) use (
            $cleanName,
            $named,
            $passkeys,
            $waiting,
            $invite,
            $fold,
            $usage,
        ): int {
            $name = $cleanName($args);
            if ($name === null) {
                return $usage(
                    'inviter "Navn" (1 til 40 tegn: bogstaver, tal, mellemrum, punktum, bindestreg)',
                );
            }
            $found = $named($name);
            if (count($found) > 1) {
                echo 'Flere medlemmer hedder ' . $name . ". Ret det, før du inviterer.\n";
                return 1;
            }
            if (count($found) === 1 && $passkeys($found[0]['id']) !== []) {
                echo $found[0]['navn'] .
                    ' er allerede medlem. Brug inviter-enhed "' .
                    $found[0]['navn'] .
                    "\" for en ny enhed.\n";
                return 1;
            }
            $member = $found[0]['id'] ?? null;
            $replace = [];
            foreach ($waiting() as $pending) {
                if (
                    $member !== null
                        ? $pending['medlem'] === $member
                        : $pending['medlem'] === null && $fold($pending['navn']) === $fold($name)
                ) {
                    $replace[] = $pending['id'];
                }
            }
            $invite($found[0]['navn'] ?? $name, $member, $replace);
            if ($replace !== []) {
                echo "Den tidligere invitation til samme navn virker ikke længere.\n";
            }
            return 0;
        },
    ],
    'inviter-enhed' => [
        'help' => 'Giver et medlem en passkey mere: inviter-enhed "Navn"',
        'run' => static function (array $args) use ($cleanName, $named, $invite, $usage): int {
            $name = $cleanName($args);
            if ($name === null) {
                return $usage('inviter-enhed "Navn"');
            }
            $found = $named($name);
            if (count($found) !== 1) {
                echo $found === []
                    ? 'Intet medlem hedder ' . $name . ". Brug inviter for et nyt medlem.\n"
                    : 'Flere medlemmer hedder ' . $name . ".\n";
                return 1;
            }
            $invite($found[0]['navn'], $found[0]['id'], []);
            return 0;
        },
    ],
    'medlemmer' => [
        'help' => 'Viser medlemmer, deres passkeys og seneste brug',
        'run' => static function (array $args) use ($members, $passkeys, $waiting, $stamp): int {
            $list = $members();
            if ($list === []) {
                echo "Ingen medlemmer endnu. Brug inviter \"Navn\".\n";
            }
            foreach ($list as $member) {
                $devices = $passkeys($member['id']);
                $last =
                    $devices === []
                        ? null
                        : max(
                            array_map(
                                static fn(array $row): int => (int) ($row['brugt'] ?? 0),
                                $devices,
                            ),
                        );
                echo $member['navn'] .
                    '  (oprettet ' .
                    $stamp($member['oprettet']) .
                    ', sidst brugt ' .
                    $stamp($last ?: null) .
                    ")\n";
                if ($devices === []) {
                    echo "  ingen passkey endnu\n";
                }
                foreach ($devices as $row) {
                    $traits = array_filter([
                        $row['synk'] ? 'synkroniseret' : null,
                        $row['prf'] ? 'PRF' : 'uden PRF',
                    ]);
                    echo '  ' .
                        $row['id'] .
                        '  ' .
                        str_pad($row['navn'], 14) .
                        str_pad(implode(', ', $traits), 24) .
                        'brugt ' .
                        $stamp($row['brugt']) .
                        "\n";
                }
            }
            $pending = $waiting();
            if ($pending !== []) {
                echo "Invitationer der venter:\n";
                foreach ($pending as $row) {
                    echo '  ' .
                        $row['navn'] .
                        ($row['medlem'] === null ? '' : ' (ny enhed)') .
                        ', udløber ' .
                        $stamp($row['udloeber']) .
                        "\n";
                }
            }
            return 0;
        },
    ],
    'fjern' => [
        'help' =>
            'Fjerner et medlem, dets passkeys, sessioner og ventende invitationer: fjern "Navn"',
        'run' => static function (array $args) use (
            $cleanName,
            $named,
            $waiting,
            $fold,
            $usage,
        ): int {
            $name = $cleanName($args);
            if ($name === null) {
                return $usage('fjern "Navn"');
            }
            $found = $named($name);
            if (count($found) > 1) {
                echo 'Flere medlemmer hedder ' . $name . ". Brug fjern-passkey.\n";
                return 1;
            }
            $member = $found[0] ?? null;
            $invites = array_values(
                array_filter(
                    $waiting(),
                    static fn(array $row): bool => ($member !== null &&
                        $row['medlem'] === $member['id']) ||
                        ($row['medlem'] === null && $fold($row['navn']) === $fold($name)),
                ),
            );
            if ($member === null && $invites === []) {
                echo 'Intet medlem og ingen ventende invitation hedder ' . $name . ".\n";
                return 1;
            }
            $display = $member['navn'] ?? $invites[0]['navn'];
            [$count, $dropped] = tx(static function () use ($member, $invites, $display): array {
                $dropped = 0;
                foreach ($invites as $invite) {
                    $dropped += db_run('DELETE FROM invitation WHERE id = ? AND brugt IS NULL', [
                        $invite['id'],
                    ])->rowCount();
                }
                if ($member === null) {
                    log_append('fjern', null, ['navn' => $display, 'invitationer' => $dropped]);
                    return [0, $dropped];
                }
                $id = $member['id'];
                db_run('UPDATE medlem SET fjernet = ? WHERE id = ? AND fjernet IS NULL', [
                    now(),
                    $id,
                ]);
                $sessions = db_run('DELETE FROM session WHERE medlem = ?', [$id])->rowCount();
                $removed = db_run('DELETE FROM passkey WHERE medlem = ?', [$id])->rowCount();
                db_run('DELETE FROM invitation WHERE medlem = ? AND brugt IS NULL', [$id]);
                log_append('fjern', null, [
                    'navn' => $display,
                    'passkeys' => $removed,
                    'sessioner' => $sessions,
                    'invitationer' => $dropped,
                ]);
                return [$removed, $dropped];
            });
            if ($member === null) {
                echo $dropped === 1
                    ? 'Invitationen til ' . $display . " er slettet. Linket virker ikke længere.\n"
                    : $dropped .
                        ' invitationer til ' .
                        $display .
                        " er slettet. Linkene virker ikke længere.\n";
                return 0;
            }
            echo $display .
                ' er fjernet med ' .
                $count .
                ' passkey' .
                ($count === 1 ? '' : 's') .
                ". Alle sessioner er lukket.\n";
            if ($dropped > 0) {
                echo $dropped === 1
                    ? 'Den ventende invitation til ' . $display . " er også slettet.\n"
                    : $dropped . ' ventende invitationer til ' . $display . " er også slettet.\n";
            }
            return 0;
        },
    ],
    'fjern-passkey' => [
        'help' => 'Fjerner én passkey og dens sessioner: fjern-passkey <id>',
        'run' => static function (array $args) use ($usage): int {
            $id = $args[0] ?? '';
            if (count($args) !== 1 || !preg_match('/^[0-9a-f]{16}$/D', $id)) {
                return $usage('fjern-passkey <id> (16 tegn, se medlemmer)');
            }
            $row = db_run(
                'SELECT p.id, p.medlem, p.enhed, m.navn FROM passkey p JOIN medlem m ON m.id = p.medlem WHERE p.id = ?',
                [$id],
            )->fetch();
            if ($row === false) {
                echo 'Ingen passkey med id ' . $id . ".\n";
                return 1;
            }
            $name = open_sealed('medlem', 'navn', $row['medlem'], $row['navn']);
            $label = open_sealed('passkey', 'enhed', $id, $row['enhed']);
            $left = tx(static function () use ($id, $row, $name, $label): int {
                db_run('DELETE FROM session WHERE passkey = ?', [$id]);
                db_run('DELETE FROM passkey WHERE id = ?', [$id]);
                log_append('fjern', null, ['navn' => $name, 'passkey' => $id, 'enhed' => $label]);
                return (int) db_run('SELECT COUNT(*) FROM passkey WHERE medlem = ?', [
                    $row['medlem'],
                ])->fetchColumn();
            });
            echo 'Passkey ' .
                $id .
                ' (' .
                $label .
                ') for ' .
                $name .
                " er fjernet, og dens sessioner er lukket.\n";
            if ($left === 0) {
                echo $name .
                    ' har ingen passkeys tilbage. Brug inviter-enhed "' .
                    $name .
                    "\" for at give adgang igen.\n";
            }
            return 0;
        },
    ],
];
