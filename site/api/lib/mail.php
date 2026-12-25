<?php
declare(strict_types=1);

require_once __DIR__ . '/clock.php';
require_once __DIR__ . '/confirmation-mail.php';
require_once __DIR__ . '/storage.php';

const MAIL_SERVER = 'smtp.example.com:587';
const CONNECT_SECONDS = 10;
const ANSWER_SECONDS = 15;

function send_confirmation(string $to, string $code): bool
{
    $message = confirmation_message($to, $code);
    $local = PHP_SAPI === 'cli-server';
    $test = $local ? (string) getenv('BMO_SMTP_TEST') : '';
    if ($local && $test === '') {
        return getenv('BMO_POST_NEDE') !== '1' && put_in_folder($message);
    }
    $account = read_json(data_folder() . '/smtp.json');
    if (!is_string($account['bruger'] ?? null) || !is_string($account['kode'] ?? null)) {
        return false;
    }
    [$server, $certificate] = $test === '' ? [MAIL_SERVER, ''] : explode('|', $test, 2) + [1 => ''];
    $sent = implode("\r\n", [
        'Date: ' . date(DATE_RFC2822),
        'Message-ID: <' . bin2hex(random_bytes(16)) . '@ostmedbolle.dk>',
        $message,
    ]);
    return smtp_send($server, $certificate, $account['bruger'], $account['kode'], $to, $sent);
}

function put_in_folder(string $message): bool
{
    $folder = data_folder() . '/post';
    if (!is_dir($folder)) {
        mkdir($folder, 0700);
    }
    $file = "$folder/" . clock() . '-' . bin2hex(random_bytes(4)) . '.eml';
    return file_put_contents($file, $message) !== false;
}

function confirmation_message(string $to, string $code): string
{
    $boundary = 'bmo-' . bin2hex(random_bytes(12));
    return implode("\r\n", [
        "To: $to",
        'Subject: =?UTF-8?B?' . base64_encode(CONFIRMATION_SUBJECT) . '?=',
        'From: ostmedbolle.dk <' . SENDER . '>',
        'Reply-To: ' . SENDER,
        'MIME-Version: 1.0',
        "Content-Type: multipart/alternative; boundary=\"$boundary\"",
        '',
        mail_part($boundary, 'text/plain', confirmation_text($code)) .
        mail_part($boundary, 'text/html', confirmation_html($code)) .
        "--$boundary--",
        '',
    ]);
}

function mail_part(string $boundary, string $type, string $content): string
{
    return implode("\r\n", [
        "--$boundary",
        "Content-Type: $type; charset=UTF-8",
        'Content-Transfer-Encoding: base64',
        '',
        chunk_split(base64_encode($content)),
    ]);
}

function smtp_send(
    string $server,
    string $certificate,
    string $user,
    string $password,
    string $to,
    string $message,
): bool {
    $tls = [
        'peer_name' => explode(':', $server)[0],
        'verify_peer' => true,
        'verify_peer_name' => true,
        ...$certificate === '' ? [] : ['cafile' => $certificate],
    ];
    $connection = @stream_socket_client(
        "tcp://$server",
        $code,
        $reason,
        CONNECT_SECONDS,
        STREAM_CLIENT_CONNECT,
        stream_context_create(['ssl' => $tls]),
    );
    if ($connection === false) {
        return false;
    }
    stream_set_timeout($connection, ANSWER_SECONDS);
    $say = fn(string $line, int $expected): bool => fwrite($connection, "$line\r\n") !== false &&
        smtp_answer($connection) === $expected;
    $sent =
        smtp_answer($connection) === 220 &&
        $say('EHLO ostmedbolle.dk', 250) &&
        $say('STARTTLS', 220) &&
        @stream_socket_enable_crypto($connection, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) === true &&
        $say('EHLO ostmedbolle.dk', 250) &&
        $say('AUTH LOGIN', 334) &&
        $say(base64_encode($user), 334) &&
        $say(base64_encode($password), 235) &&
        $say('MAIL FROM:<' . SENDER . '>', 250) &&
        $say("RCPT TO:<$to>", 250) &&
        $say('DATA', 354) &&
        $say(preg_replace('/^\./m', '..', $message) . "\r\n.", 250);
    @fwrite($connection, "QUIT\r\n");
    fclose($connection);
    return $sent;
}

/** @param resource $connection */
function smtp_answer($connection): int
{
    do {
        $line = fgets($connection, 1000);
    } while ($line !== false && substr($line, 3, 1) === '-');
    return (int) substr((string) $line, 0, 3);
}
