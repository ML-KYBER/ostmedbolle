<?php
declare(strict_types=1);

if (
    PHP_SAPI !== 'cli' ||
    getenv('STUDIO_MODE') !== 'test' ||
    (string) getenv('STUDIO_DATA') === ''
) {
    fwrite(STDERR, "Only for tests: needs STUDIO_MODE=test and STUDIO_DATA\n");
    exit(2);
}

$app = (string) getenv('STUDIO_APP') ?: dirname(__DIR__, 3) . '/studio/app';
require $app . '/start.php';

$args = array_slice($_SERVER['argv'], 1);
$json = in_array('--json', $args, true);
$names = array_values(array_filter($args, static fn(string $arg): bool => $arg !== '--json'));
$name = $names[0] ?? 'Test A';

$member = random_id();
$passkey = random_id();
$handle = b64u(random_bytes(16));
$credential = b64u(random_bytes(16));
$time = now();

tx(static function () use ($member, $passkey, $handle, $credential, $name, $time): void {
    db_run('INSERT INTO medlem (id, navn, haandtag, haandtag_h, oprettet) VALUES (?, ?, ?, ?, ?)', [
        $member,
        seal('medlem', 'navn', $member, $name),
        seal('medlem', 'haandtag', $member, $handle),
        lookup('haandtag', $handle),
        $time,
    ]);
    db_run(
        'INSERT INTO passkey
             (id, medlem, kid_h, kid, pk, alg, taeller, enhed, prf, synk, oprettet, brugt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $passkey,
            $member,
            lookup('kid', $credential),
            seal('passkey', 'kid', $passkey, $credential),
            seal('passkey', 'pk', $passkey, b64u(random_bytes(77))),
            -7,
            0,
            seal('passkey', 'enhed', $passkey, 'Testenhed'),
            1,
            0,
            $time,
            $time,
        ],
    );
});

$token = session_create($member, $passkey);
echo $json ? json_encode(['cookie' => $token, 'medlem' => $member, 'passkey' => $passkey]) : $token,
    "\n";
