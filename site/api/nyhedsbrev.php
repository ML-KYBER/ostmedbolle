<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/guard.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/mail.php';
require_once __DIR__ . '/lib/newsletter.php';
require_once __DIR__ . '/lib/confirmation-page.php';

$token = $_GET['bekraeft'] ?? null;
serve($token === null ? ['POST'] : ['GET', 'HEAD', 'POST'], function (string $method) use (
    $token,
): array|string {
    $now = clock();
    if ($token !== null) {
        return answer_link($token, $method === 'POST', $now);
    }
    $request = read_request();
    return match ($request['action'] ?? '') {
        'start' => new_challenge('nyhed', $now),
        'tilmeld' => join_newsletter($request, $now),
        'afmeld' => leave_newsletter($request, $now),
        default => refuse(400, 'input'),
    };
});

function newsletter_list(int $now): PDO
{
    $db = newsletter_database();
    forget_unconfirmed($db, $now);
    return $db;
}

/**
 * The answer is the same whoever is on the list, also when the mail fails.
 *
 * @param array<mixed> $request
 * @return array{ok: true}
 */
function join_newsletter(array $request, int $now): array
{
    $name = first_name($request['navn'] ?? null);
    $email = $request['email'] ?? null;
    if (!is_mail_address($email) || ($request['ja'] ?? null) !== true) {
        refuse(400, 'input');
    }
    $nonce = solved_challenge('nyhed', $request, $now);
    $db = newsletter_list($now);
    $token = sign_up($db, $email, $name, $nonce, $now);
    if ($token !== null) {
        register_shutdown_function(send_after_answer(...), $db, $email, $token);
    }
    return ['ok' => true];
}

/** The time a mail takes would tell a new address from one on the list. */
function send_after_answer(PDO $db, string $email, string $token): void
{
    foreach (['fastcgi_finish_request', 'litespeed_finish_request'] as $finish) {
        if (function_exists($finish)) {
            $finish();
        }
    }
    try {
        if (!send_confirmation($email, $token)) {
            forget_unsent($db, $token);
            error_log('ostmedbolle: a confirmation mail was not sent');
        }
    } catch (Throwable $error) {
        log_failure($error);
    }
}

/** Opening the link changes nothing, because mail scanners open links too. */
function answer_link(mixed $token, bool $pressed, int $now): string
{
    header('Content-Type: text/html; charset=utf-8');
    if (!is_string($token) || !preg_match('/^[0-9a-f]{48}$/D', $token)) {
        http_response_code(410);
        return old_link_page();
    }
    try {
        $db = newsletter_list($now);
        $code = $pressed ? confirm_signup($db, $token, $now) : null;
        if ($code !== null) {
            return confirmed_page($code);
        }
        if (!$pressed && signup_with($db, 'venter', $token) !== null) {
            return question_page($token);
        }
        http_response_code(410);
        $listed = signup_with($db, 'tilmeldt', $token);
        return $listed === null ? old_link_page() : used_link_page($listed['kode']);
    } catch (Throwable $error) {
        log_failure($error);
        http_response_code(500);
        return failure_page();
    }
}

/**
 * @param array<mixed> $request
 * @return array{ok: true}
 */
function leave_newsletter(array $request, int $now): array
{
    $code = $request['kode'] ?? null;
    if (!is_string($code) || !preg_match('/^[0-9a-f]{48}$/', $code)) {
        refuse(400, 'input');
    }
    leave(newsletter_list($now), $code);
    return ['ok' => true];
}

function first_name(mixed $given): string
{
    $short = is_string($given) && strlen($given) <= 200 ? $given : '';
    $name = trim((string) preg_replace('/\s+/u', ' ', $short));
    $letters = '/^\p{L}[\p{L}\p{M}\x{27}\x{2019} .-]{0,49}$/Du';
    return preg_match($letters, $name) ? $name : refuse(400, 'input');
}

/** @phpstan-assert-if-true string $given */
function is_mail_address(mixed $given): bool
{
    return is_string($given) &&
        strlen($given) <= 254 &&
        filter_var($given, FILTER_VALIDATE_EMAIL) !== false &&
        !preg_match('/["\\\\<>\s[:cntrl:]]/', $given);
}
