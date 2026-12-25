<?php
declare(strict_types=1);

require_once __DIR__ . '/secret.php';

/** One IPv6 customer has a whole /64, so that is what counts as one network. */
function client_network(): string
{
    $address = server_value('REMOTE_ADDR');
    $bytes = @inet_pton($address);
    if ($bytes === false || strlen($bytes) !== 16) {
        return $address;
    }
    $mapped = str_repeat("\0", 10) . "\xff\xff";
    return str_starts_with($bytes, $mapped)
        ? (string) inet_ntop(substr($bytes, 12))
        : bin2hex(substr($bytes, 0, 8)) . '::/64';
}

function network_code(string $purpose, string $day): string
{
    $key = hash_hmac('sha256', "$purpose-ip|$day", secret(), true);
    return substr(hash_hmac('sha256', client_network(), $key), 0, 32);
}

/** @param array<mixed> $request */
function device_code(array $request): string
{
    $device = $request['enhed'] ?? null;
    return is_string($device) && preg_match('/^[0-9a-f]{64}$/', $device)
        ? $device
        : refuse(400, 'input');
}
