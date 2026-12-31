<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/members.php';

$cleanName = static function (array $args): ?string {
    $name = preg_replace('/\s+/u', ' ', trim(implode(' ', $args)));
    $valid =
        is_string($name) &&
        preg_match('/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .\'-]{0,39}$/uD', $name) === 1;
    return $valid ? $name : null;
};

$showInvitation = static function (string $name, string $code): void {
    echo 'Invitation til ' . $name . ":\n" . config('origin') . '/#invit=' . $code . "\n";
    echo 'Linket virker én gang og udløber om 24 timer. Send det kun til ' . $name . ".\n";
};

$stamp = static fn(?int $time): string => $time === null ? 'aldrig' : date('Y-m-d H:i', $time);

$usage = static function (string $line): int {
    echo 'Brug: ' . $line . "\n";
    return 2;
};

$showMember = static function (array $member) use ($stamp): void {
    $devices = member_devices($member['id']);
    $last = max([0, ...array_column($devices, 'brugt')]);
    echo $member['navn'] .
        '  (oprettet ' .
        $stamp($member['oprettet']) .
        ', sidst brugt ' .
        $stamp($last ?: null) .
        ")\n";
    if ($devices === []) {
        echo "  ingen passkey endnu\n";
    }
    foreach ($devices as $device) {
        $traits =
            ($device['synk'] ? 'synkroniseret, ' : '') . ($device['prf'] ? 'PRF' : 'uden PRF');
        echo '  ' .
            $device['id'] .
            '  ' .
            str_pad($device['navn'], 14) .
            str_pad($traits, 24) .
            'brugt ' .
            $stamp($device['brugt']) .
            "\n";
    }
};

$askForNewTeamKey = static function (bool $hadTeamKey): void {
    if ($hadTeamKey && team_key_is_lost()) {
        echo "Ingen enhed har holdets nøgle mere. Den næste, der låser op, laver en ny.\n";
    } elseif ($hadTeamKey) {
        echo "Holdets nøgle skal skiftes nu. Det gør et medlem i Studio under Sikkerhed.\n";
    }
};

$keepLastTeamKey = static function (bool $isLast, bool $isSure): bool {
    if ($isSure || !$isLast) {
        return false;
    }
    echo "Her ligger den eneste kopi af holdets nøgle. Uden den kan ingen læse kladder, private noter og statistik igen.\n";
    echo "Giv først en anden enhed adgang på Hjem i Studio. Er enheden væk for altid, så skriv --alligevel til sidst.\n";
    return true;
};

/** @return array{list<string>, bool} the arguments, and whether the last one is --alligevel */
$readSure = static fn(array $args): array => end($args) === '--alligevel'
    ? [array_slice($args, 0, -1), true]
    : [$args, false];

return [
    'inviter' => [
        'help' => 'Inviterer et nyt medlem: inviter "Navn"',
        'run' => static function (array $args) use ($cleanName, $showInvitation, $usage): int {
            $name = $cleanName($args);
            if ($name === null) {
                return $usage(
                    'inviter "Navn" (1 til 40 tegn: bogstaver, tal, mellemrum, punktum, bindestreg)',
                );
            }
            $found = members_named($name);
            if (count($found) > 1) {
                echo 'Flere medlemmer hedder ' . $name . ". Ret det, før du inviterer.\n";
                return 1;
            }
            if (count($found) === 1 && member_devices($found[0]['id']) !== []) {
                echo $found[0]['navn'] .
                    ' er allerede medlem. Brug inviter-enhed "' .
                    $found[0]['navn'] .
                    "\" for en ny enhed.\n";
                return 1;
            }
            $member = $found[0]['id'] ?? null;
            $replace = $member === null ? invitations_unopened($name) : invitations_of($member);
            $display = $found[0]['navn'] ?? $name;
            $showInvitation($display, invitation_create($display, $member, $replace));
            if ($replace !== []) {
                echo "Den tidligere invitation til samme navn virker ikke længere.\n";
            }
            return 0;
        },
    ],
    'inviter-enhed' => [
        'help' => 'Giver et medlem en passkey mere: inviter-enhed "Navn"',
        'run' => static function (array $args) use ($cleanName, $showInvitation, $usage): int {
            $name = $cleanName($args);
            if ($name === null) {
                return $usage('inviter-enhed "Navn"');
            }
            $found = members_named($name);
            if (count($found) !== 1) {
                echo $found === []
                    ? 'Intet medlem hedder ' . $name . ". Brug inviter for et nyt medlem.\n"
                    : 'Flere medlemmer hedder ' . $name . ".\n";
                return 1;
            }
            $display = $found[0]['navn'];
            $showInvitation($display, invitation_create($display, $found[0]['id'], []));
            return 0;
        },
    ],
    'medlemmer' => [
        'help' => 'Viser medlemmer, deres passkeys og seneste brug',
        'run' => static function (array $args) use ($showMember, $stamp): int {
            $members = member_list();
            if ($members === []) {
                echo "Ingen medlemmer endnu. Brug inviter \"Navn\".\n";
            }
            foreach ($members as $member) {
                $showMember($member);
            }
            $pending = invitations_waiting();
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
            $askForNewTeamKey,
            $cleanName,
            $keepLastTeamKey,
            $readSure,
            $usage,
        ): int {
            [$args, $isSure] = $readSure($args);
            $name = $cleanName($args);
            if ($name === null) {
                return $usage('fjern "Navn"');
            }
            $found = members_named($name);
            if (count($found) > 1) {
                echo 'Flere medlemmer hedder ' . $name . ". Brug fjern-passkey.\n";
                return 1;
            }
            $member = $found[0] ?? null;
            $invitations = invitations_unopened($name);
            if ($member === null && $invitations === []) {
                echo 'Intet medlem og ingen ventende invitation hedder ' . $name . ".\n";
                return 1;
            }
            if ($member === null) {
                $display = $invitations[0]['navn'];
                $dropped = invitations_withdraw($display, $invitations);
                echo $dropped === 1
                    ? 'Invitationen til ' . $display . " er slettet. Linket virker ikke længere.\n"
                    : $dropped .
                        ' invitationer til ' .
                        $display .
                        " er slettet. Linkene virker ikke længere.\n";
                return 0;
            }
            if ($keepLastTeamKey(team_key_would_be_lost('medlem', $member['id']), $isSure)) {
                return 1;
            }
            $display = $member['navn'];
            $invitations = [...invitations_of($member['id']), ...$invitations];
            [
                'passkeys' => $passkeys,
                'invitations' => $dropped,
                'hadTeamKey' => $hadTeamKey,
            ] = member_remove($member['id'], $display, $invitations);
            echo $display .
                ' er fjernet med ' .
                $passkeys .
                ' passkey' .
                ($passkeys === 1 ? '' : 's') .
                ". Alle sessioner er lukket.\n";
            if ($dropped > 0) {
                echo $dropped === 1
                    ? 'Den ventende invitation til ' . $display . " er også slettet.\n"
                    : $dropped . ' ventende invitationer til ' . $display . " er også slettet.\n";
            }
            $askForNewTeamKey($hadTeamKey);
            return 0;
        },
    ],
    'fjern-passkey' => [
        'help' => 'Fjerner én passkey og dens sessioner: fjern-passkey <id>',
        'run' => static function (array $args) use (
            $askForNewTeamKey,
            $keepLastTeamKey,
            $readSure,
            $usage,
        ): int {
            [$args, $isSure] = $readSure($args);
            $id = $args[0] ?? '';
            if (count($args) !== 1 || !preg_match('/^[0-9a-f]{16}$/D', $id)) {
                return $usage('fjern-passkey <id> (16 tegn, se medlemmer)');
            }
            if ($keepLastTeamKey(team_key_would_be_lost('id', $id), $isSure)) {
                return 1;
            }
            $removed = passkey_remove($id);
            if ($removed === null) {
                echo 'Ingen passkey med id ' . $id . ".\n";
                return 1;
            }
            [
                'name' => $name,
                'device' => $device,
                'left' => $left,
                'hadTeamKey' => $hadTeamKey,
            ] = $removed;
            echo 'Passkey ' .
                $id .
                ' (' .
                $device .
                ') for ' .
                $name .
                " er fjernet, og dens sessioner er lukket.\n";
            if ($left === 0) {
                echo $name .
                    ' har ingen passkeys tilbage. Brug inviter-enhed "' .
                    $name .
                    "\" for at give adgang igen.\n";
            }
            $askForNewTeamKey($hadTeamKey);
            return 0;
        },
    ],
];
