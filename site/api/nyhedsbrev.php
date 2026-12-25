<?php
declare(strict_types=1);

require __DIR__ . '/_faelles.php';

const PR_TIME = 10;
const PR_DOEGN = 30;
const ALLE_DOEGN = 300;
const IGEN_EFTER = 86400;
const SAMTYKKE = '2026-12-05b';
const AFSENDER = 'kontakt@ostmedbolle.dk';
const POSTHUS = 'smtp.example.com:587';
const SIDE = 'https://ostmedbolle.dk';
const EMNE = 'Du står på listen. Nyhedsbrevet er i ovnen.';

function nu(): int
{
    return time() + (PHP_SAPI === 'cli-server' ? (int) getenv('BMO_FORSKYD') : 0);
}

function db(): PDO
{
    $f = data_dir() . '/nyhed.sqlite';
    $db = new PDO('sqlite:' . $f, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000');
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() === 2) {
        return $db;
    }
    $l = fopen(data_dir() . '/nyhed.lock', 'c');
    flock($l, LOCK_EX);
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() !== 2) {
        @chmod($f, 0600);
        $db->exec('PRAGMA journal_mode = WAL');
        $db->exec(
            'CREATE TABLE IF NOT EXISTS tilmeldt (noegle TEXT PRIMARY KEY, email TEXT NOT NULL, tid INTEGER NOT NULL, samtykke TEXT NOT NULL, kode TEXT NOT NULL UNIQUE, sendt INTEGER NOT NULL, navn TEXT)',
        );
        if (
            !in_array(
                'navn',
                $db->query('PRAGMA table_info(tilmeldt)')->fetchAll(PDO::FETCH_COLUMN, 1),
                true,
            )
        ) {
            $db->exec('ALTER TABLE tilmeldt ADD COLUMN navn TEXT');
        }
        $db->exec('CREATE TABLE IF NOT EXISTS brugt (nonce TEXT PRIMARY KEY, t INTEGER NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL)');
        $db->exec('CREATE INDEX IF NOT EXISTS rl_ip ON rl (ip, t)');
        $db->exec('PRAGMA user_version = 2');
    }
    flock($l, LOCK_UN);
    fclose($l);
    return $db;
}

function brev(string $kode): array
{
    $afmeld = SIDE . '/#afmeld=' . $kode;
    $politik = SIDE . '/#privatliv';
    $tak = 'Tak, fordi du skrev dig op. Du står nu på listen til nyhedsbrevet fra ostmedbolle.dk.';
    $aerligt =
        'nyhedsbrevet er ikke koblet til endnu. Det er en funktion, der kommer snart, så indtil videre er det her den eneste mail, du får fra os.';
    $senere =
        'Når det går i gang, sender vi nyt om anmeldelser, nye steder på Bollekortet og vinderen af Folkets næste bolle. Højst én mail om måneden.';
    $fortrudt = 'Var det ikke dig, eller har du fortrudt?';
    $gemmer =
        'Vi gemmer kun dit fornavn, din mailadresse, tidspunktet og den tekst, du sagde ja til.';
    $hvem =
        'Ostmedbolle.dk er en legeplads inspireret af et skoleprojekt om Bolle med Ost. Det er os, ikke Bolle med Ost, der sender denne mail.';
    $tekst =
        implode("\r\n\r\n", [
            'Hej',
            $tak,
            'Helt ærligt: ' . $aerligt,
            $senere,
            $fortrudt .
            " Afmeld her, så sletter vi dit navn og din mailadresse med det samme:\r\n" .
            $afmeld,
            $gemmer . " Læs mere i privatlivspolitikken:\r\n" . $politik,
            "Hilsen holdet bag ostmedbolle.dk\r\n" . AFSENDER,
            $hvem,
        ]) . "\r\n";
    $p = 'margin:0 0 16px;font-size:16px;line-height:1.5;';
    $lille = 'margin:0 0 12px;font-size:13px;line-height:1.5;color:#6b5a4c;';
    $a = 'color:#2b1d14;text-decoration:underline;';
    $html =
        '<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' .
        EMNE .
        '</title></head>' .
        '<body style="margin:0;padding:24px 12px;background:#f9f3e8;color:#2b1d14;font-family:Arial,Helvetica,sans-serif;">' .
        '<div style="max-width:460px;margin:0 auto;padding:28px 24px 20px;background:#fff9ee;border:2px solid #2b1d14;border-radius:20px;">' .
        '<p style="margin:0 0 16px;font-size:28px;line-height:1.15;font-weight:bold;color:#e0501d;">Du står på listen</p>' .
        '<p style="' .
        $p .
        '">' .
        $tak .
        '</p>' .
        '<p style="' .
        $p .
        '"><strong>Helt ærligt:</strong> ' .
        $aerligt .
        '</p>' .
        '<p style="' .
        $p .
        '">' .
        $senere .
        '</p>' .
        '<p style="' .
        $p .
        '">' .
        $fortrudt .
        ' <a href="' .
        $afmeld .
        '" style="' .
        $a .
        '">Afmeld her</a>, så sletter vi dit navn og din mailadresse med det samme.</p>' .
        '<p style="' .
        $lille .
        '">' .
        $gemmer .
        ' <a href="' .
        $politik .
        '" style="' .
        $a .
        '">Læs privatlivspolitikken</a>.</p>' .
        '<p style="' .
        $lille .
        '">Hilsen holdet bag ostmedbolle.dk<br><a href="mailto:' .
        AFSENDER .
        '" style="' .
        $a .
        '">' .
        AFSENDER .
        '</a></p>' .
        '<p style="margin:0;font-size:13px;line-height:1.5;color:#6b5a4c;">' .
        $hvem .
        '</p>' .
        '</div></body></html>';
    return [$tekst, $html];
}

function smtp(array $konto, string $til, string $besked, string $test): bool
{
    [$vaert, $ca] = $test === '' ? [POSTHUS, ''] : explode('|', $test, 2) + [1 => ''];
    $ssl = [
        'peer_name' => explode(':', $vaert)[0],
        'verify_peer' => true,
        'verify_peer_name' => true,
    ];
    if ($ca !== '') {
        $ssl['cafile'] = $ca;
    }
    $s = @stream_socket_client(
        'tcp://' . $vaert,
        $nr,
        $fejl,
        10,
        STREAM_CLIENT_CONNECT,
        stream_context_create(['ssl' => $ssl]),
    );
    if ($s === false) {
        return false;
    }
    stream_set_timeout($s, 15);
    $svar = function () use ($s): int {
        do {
            $l = fgets($s, 1000);
        } while ($l !== false && strlen($l) > 3 && $l[3] === '-');
        return $l === false ? 0 : (int) substr($l, 0, 3);
    };
    $sig = fn(string $linje, int $vent): bool => fwrite($s, $linje . "\r\n") !== false &&
        $svar() === $vent;
    $ok =
        $svar() === 220 &&
        $sig('EHLO ostmedbolle.dk', 250) &&
        $sig('STARTTLS', 220) &&
        @stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) === true &&
        $sig('EHLO ostmedbolle.dk', 250) &&
        $sig('AUTH LOGIN', 334) &&
        $sig(base64_encode($konto['bruger']), 334) &&
        $sig(base64_encode($konto['kode']), 235) &&
        $sig('MAIL FROM:<' . AFSENDER . '>', 250) &&
        $sig('RCPT TO:<' . $til . '>', 250) &&
        $sig('DATA', 354) &&
        $sig(preg_replace('/^\./m', '..', $besked) . "\r\n.", 250);
    @fwrite($s, "QUIT\r\n");
    fclose($s);
    return $ok;
}

function send(string $til, string $kode): bool
{
    [$tekst, $html] = brev($kode);
    $graense = 'bmo-' . bin2hex(random_bytes(12));
    $del = fn(string $type, string $indhold): string => '--' .
        $graense .
        "\r\nContent-Type: " .
        $type .
        "; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" .
        chunk_split(base64_encode($indhold));
    $krop = $del('text/plain', $tekst) . $del('text/html', $html) . '--' . $graense . "--\r\n";
    $hoved = implode("\r\n", [
        'From: ostmedbolle.dk <' . AFSENDER . '>',
        'Reply-To: ' . AFSENDER,
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' . $graense . '"',
    ]);
    $emne = '=?UTF-8?B?' . base64_encode(EMNE) . '?=';
    $besked = 'To: ' . $til . "\r\nSubject: " . $emne . "\r\n" . $hoved . "\r\n\r\n" . $krop;
    $lokal = PHP_SAPI === 'cli-server';
    $test = $lokal ? (string) getenv('BMO_SMTP_TEST') : '';
    if ($lokal && $test === '') {
        $mappe = data_dir() . '/post';
        if (!is_dir($mappe)) {
            mkdir($mappe, 0700);
        }
        return getenv('BMO_POST_NEDE') !== '1' &&
            file_put_contents(
                $mappe . '/' . nu() . '-' . bin2hex(random_bytes(4)) . '.eml',
                $besked,
            ) !== false;
    }
    $konto = json_decode((string) @file_get_contents(data_dir() . '/smtp.json'), true);
    if (
        is_array($konto) &&
        is_string($konto['bruger'] ?? null) &&
        is_string($konto['kode'] ?? null)
    ) {
        return smtp(
            $konto,
            $til,
            'Date: ' .
                date(DATE_RFC2822) .
                "\r\nMessage-ID: <" .
                bin2hex(random_bytes(16)) .
                '@ostmedbolle.dk>' .
                "\r\n" .
                $besked,
            $test,
        );
    }
    return false;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    reply(405, ['error' => 'method']);
}
$now = nu();
$in = indgang();
$action = $in['action'] ?? '';

if ($action === 'start') {
    opgave('nyhed', $now);
}

if ($action !== 'tilmeld' && $action !== 'afmeld') {
    reply(400, ['error' => 'input']);
}

$email = '';
$navn = '';
$kode = '';
$nonce = null;
if ($action === 'tilmeld') {
    $email = $in['email'] ?? null;
    $navn = $in['navn'] ?? null;
    $navn =
        is_string($navn) && strlen($navn) <= 200
            ? trim((string) preg_replace('/\s+/u', ' ', $navn))
            : '';
    if (
        !preg_match('/^\p{L}[\p{L}\p{M}\x{27}\x{2019} .-]{0,49}$/Du', $navn) ||
        !is_string($email) ||
        strlen($email) > 254 ||
        filter_var($email, FILTER_VALIDATE_EMAIL) === false ||
        ($in['ja'] ?? null) !== true
    ) {
        reply(400, ['error' => 'input']);
    }
    $nonce = bevis('nyhed', $in, $now);
} else {
    $kode = $in['kode'] ?? null;
    if (!is_string($kode) || !preg_match('/^[0-9a-f]{48}$/', $kode)) {
        reply(400, ['error' => 'input']);
    }
}

$dag = date('Y-m-d', $now);
$net = net((string) ($_SERVER['REMOTE_ADDR'] ?? ''));
$ip = ipkode($net, $dag);
$ipr = [$ip, ipkode($net, date('Y-m-d', (int) strtotime('yesterday', $now)))];
$noegle = strtolower($email);
$post = false;

try {
    $db = db();
    if ($action === 'afmeld') {
        $db->prepare('DELETE FROM tilmeldt WHERE kode = ?')->execute([$kode]);
        reply(200, ['ok' => true]);
    }
    $db->exec('BEGIN IMMEDIATE');
    $db->prepare('DELETE FROM brugt WHERE t < ?')->execute([$now - MAX_TID - 60]);
    $db->prepare('DELETE FROM rl WHERE t < ?')->execute([$now - 86400]);
    $q = $db->prepare('SELECT COUNT(*) FROM rl WHERE ip IN (?, ?) AND t > ?');
    $q->execute([...$ipr, $now - 3600]);
    $time = (int) $q->fetchColumn();
    $q->execute([...$ipr, $now - 86400]);
    if ($time >= PR_TIME || (int) $q->fetchColumn() >= PR_DOEGN) {
        $db->exec('ROLLBACK');
        reply(429, ['error' => 'rate']);
    }
    if ((int) $db->query('SELECT COUNT(*) FROM rl')->fetchColumn() >= ALLE_DOEGN) {
        $db->exec('ROLLBACK');
        reply(429, ['error' => 'travlt']);
    }
    $db->prepare('INSERT INTO rl (ip, t) VALUES (?, ?)')->execute([$ip, $now]);
    $q = $db->prepare('INSERT INTO brugt (nonce, t) VALUES (?, ?) ON CONFLICT(nonce) DO NOTHING');
    $q->execute([$nonce, $now]);
    if ($q->rowCount() === 0) {
        $db->exec('ROLLBACK');
        reply(400, ['error' => 'token']);
    }
    $q = $db->prepare('SELECT kode, sendt FROM tilmeldt WHERE noegle = ?');
    $q->execute([$noegle]);
    $har = $q->fetch(PDO::FETCH_ASSOC);
    if ($har === false) {
        $kode = bin2hex(random_bytes(24));
        $db->prepare(
            'INSERT INTO tilmeldt (noegle, email, tid, samtykke, kode, sendt, navn) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )->execute([$noegle, $email, $now, SAMTYKKE, $kode, $now, $navn]);
        $post = true;
    } elseif ($now - (int) $har['sendt'] >= IGEN_EFTER) {
        $kode = (string) $har['kode'];
        $db->prepare('UPDATE tilmeldt SET sendt = ? WHERE noegle = ?')->execute([$now, $noegle]);
        $post = true;
    }
    $db->exec('COMMIT');
    if ($post && !send($email, $kode)) {
        $db->prepare('UPDATE tilmeldt SET sendt = 0 WHERE noegle = ?')->execute([$noegle]);
        reply(200, ['ok' => true, 'post' => false]);
    }
    reply(200, ['ok' => true]);
} catch (Throwable $e) {
    reply(500, ['error' => 'server']);
}
