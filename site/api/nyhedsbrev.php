<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/mail.php';
require_once __DIR__ . '/lib/newsletter.php';

serve(['POST'], function (): array {
    $request = read_request();
    $now = clock();
    return match ($request['action'] ?? '') {
        'start' => new_challenge('nyhed', $now),
        'tilmeld' => join_newsletter($request, $now),
        'afmeld' => leave_newsletter($request),
        default => refuse(400, 'input'),
    };
});

/**
 * @param array<mixed> $request
 * @return array{ok: true, post?: false}
 */
function join_newsletter(array $request, int $now): array
{
    $name = first_name($request['navn'] ?? null);
    $email = $request['email'] ?? null;
    if (!is_mail_address($email) || ($request['ja'] ?? null) !== true) {
        refuse(400, 'input');
    }
    $nonce = solved_challenge('nyhed', $request, $now);
    $db = newsletter_database();
    $code = sign_up($db, $email, $name, $nonce, $now);
    if ($code === null || (may_send($db) && send_confirmation($email, $code))) {
        return ['ok' => true];
    }
    mark_unsent($db, $email);
    return ['ok' => true, 'post' => false];
}

/**
 * @param array<mixed> $request
 * @return array{ok: true}
 */
function leave_newsletter(array $request): array
{
    $code = $request['kode'] ?? null;
    if (!is_string($code) || !preg_match('/^[0-9a-f]{48}$/', $code)) {
        refuse(400, 'input');
    }
    leave(newsletter_database(), $code);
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
