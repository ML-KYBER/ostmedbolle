<?php
declare(strict_types=1);

require_once __DIR__ . '/clock.php';
require_once __DIR__ . '/confirmation-mail.php';
require_once __DIR__ . '/mode.php';
require_once __DIR__ . '/storage.php';

const CONNECT_SECONDS = 10;
const ANSWER_SECONDS = 15;

function send_confirmation(string $to, #[SensitiveParameter] string $token): bool
{
    $message = confirmation_message($to, $token);
    $local = is_test_mode();
    $test = $local ? (string) getenv('BMO_SMTP_TEST') : '';
    if ($local && $test === '') {
        return getenv('BMO_POST_NEDE') !== '1' && put_in_folder($message);
    }
    $account = mail_account();
    if ($account === null) {
        return false;
    }
    [$server, $certificate] = explode('|', $test, 2) + ['', ''];
    $connection = open_mail_server($server ?: $account['server'], $certificate);
    if ($connection === null) {
        return false;
    }
    $dated = implode("\r\n", [
        'Date: ' . date(DATE_RFC2822),
        'Message-ID: <' . bin2hex(random_bytes(16)) . '@ostmedbolle.dk>',
        $message,
    ]);
    $sent =
        log_in($connection, $account['user'], $account['password']) &&
        hand_over($connection, $to, $dated);
    @fwrite($connection, "QUIT\r\n");
    fclose($connection);
    return $sent;
}

/** @return array{server: string, user: string, password: string}|null */
function mail_account(): ?array
{
    $file = read_json(data_folder() . '/smtp.json');
    $server = $file['vaert'] ?? null;
    $user = $file['bruger'] ?? null;
    $password = $file['kode'] ?? null;
    if (!is_string($server) || !is_string($user) || !is_string($password)) {
        return null;
    }
    return ['server' => $server, 'user' => $user, 'password' => $password];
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

function confirmation_message(string $to, string $token): string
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
        mail_part($boundary, 'text/plain', confirmation_text($token)) .
        mail_part($boundary, 'text/html', confirmation_html($token)) .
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

/** @return resource|null */
function open_mail_server(string $server, string $certificate)
{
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
        return null;
    }
    stream_set_timeout($connection, ANSWER_SECONDS);
    return $connection;
}

/** @param resource $connection */
function log_in($connection, string $user, #[SensitiveParameter] string $password): bool
{
    return mail_answer($connection) === 220 &&
        mail_command($connection, 'EHLO ostmedbolle.dk', 250) &&
        mail_command($connection, 'STARTTLS', 220) &&
        @stream_socket_enable_crypto($connection, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) === true &&
        mail_command($connection, 'EHLO ostmedbolle.dk', 250) &&
        mail_command($connection, 'AUTH LOGIN', 334) &&
        mail_command($connection, base64_encode($user), 334) &&
        mail_command($connection, base64_encode($password), 235);
}

/** @param resource $connection */
function hand_over($connection, string $to, string $message): bool
{
    $escaped = preg_replace('/^\./m', '..', $message);
    return mail_command($connection, 'MAIL FROM:<' . SENDER . '>', 250) &&
        mail_command($connection, "RCPT TO:<$to>", 250) &&
        mail_command($connection, 'DATA', 354) &&
        mail_command($connection, "$escaped\r\n.", 250);
}

/** @param resource $connection */
function mail_command($connection, #[SensitiveParameter] string $line, int $expected): bool
{
    return fwrite($connection, "$line\r\n") !== false && mail_answer($connection) === $expected;
}

/** @param resource $connection */
function mail_answer($connection): int
{
    do {
        $line = fgets($connection, 1000);
    } while ($line !== false && substr($line, 3, 1) === '-');
    return (int) substr((string) $line, 0, 3);
}
