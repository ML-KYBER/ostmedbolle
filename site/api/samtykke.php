<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/guard.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/consent.php';

serve(
    ['POST'],
    function (): null {
        refuse_larger_than(1024);
        [$id, $choice, $version] = consent_answer(read_request());
        try {
            log_consent($id, $choice, $version);
        } catch (Throwable $error) {
            // The choice holds in the browser, logged or not.
            log_failure($error);
        }
        return no_content();
    },
    sendAllow: true,
);

/**
 * @param array<mixed> $request
 * @return array{string, string, int}
 */
function consent_answer(array $request): array
{
    $id = $request['id'] ?? null;
    $choice = $request['valg'] ?? null;
    $version = $request['v'] ?? null;
    if (
        count($request) !== 3 ||
        !is_string($id) ||
        !preg_match('/^[A-Za-z0-9_-]{22}$/D', $id) ||
        !in_array($choice, ['ja', 'nej'], true) ||
        !is_int($version) ||
        $version < 1 ||
        $version > 99
    ) {
        refuse(400, 'input');
    }
    return [$id, $choice, $version];
}
