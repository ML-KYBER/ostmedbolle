#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."

account=$(python3 - <<'PY'
import json, pathlib, sys
file = pathlib.Path('.env')
if not file.is_file():
    sys.exit('.env mangler')
env = {}
for line in file.read_text(encoding='utf-8').splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        name, value = line.split('=', 1)
        env[name.strip()] = value.strip().strip('"').strip("'")
for name in ['BMO_SMTP_VAERT', 'BMO_SMTP_KODE']:
    if not env.get(name):
        sys.exit(f'{name} mangler i {file}')
print(json.dumps({
    'vaert': env['BMO_SMTP_VAERT'],
    'bruger': env.get('BMO_SMTP_BRUGER') or 'kontakt@ostmedbolle.dk',
    'kode': env['BMO_SMTP_KODE'],
}))
PY
)

printf '%s' "$account" | ssh ostmedbolle 'umask 077 && mkdir -p ~/data && cat > ~/data/smtp.json.ny && mv ~/data/smtp.json.ny ~/data/smtp.json'

ssh ostmedbolle php <<'PHP'
<?php
$account = json_decode((string) file_get_contents(getenv('HOME') . '/data/smtp.json'), true);
$tls = ['peer_name' => explode(':', $account['vaert'])[0], 'verify_peer' => true, 'verify_peer_name' => true];
$connection = @stream_socket_client(
    'tcp://' . $account['vaert'],
    $code,
    $reason,
    10,
    STREAM_CLIENT_CONNECT,
    stream_context_create(['ssl' => $tls]),
);
if ($connection === false) {
    exit("ingen forbindelse\n");
}
stream_set_timeout($connection, 15);
$answer = function () use ($connection): int {
    do {
        $line = fgets($connection, 1000);
    } while ($line !== false && strlen($line) > 3 && $line[3] === '-');
    return $line === false ? 0 : (int) substr($line, 0, 3);
};
$say = fn(string $line, int $expected): bool => fwrite($connection, "$line\r\n") !== false && $answer() === $expected;
$in = $answer() === 220
    && $say('EHLO ostmedbolle.dk', 250)
    && $say('STARTTLS', 220)
    && @stream_socket_enable_crypto($connection, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) === true
    && $say('EHLO ostmedbolle.dk', 250)
    && $say('AUTH LOGIN', 334)
    && $say(base64_encode($account['bruger']), 334)
    && $say(base64_encode($account['kode']), 235);
fwrite($connection, "QUIT\r\n");
echo $in ? "login ok, ingen mail sendt\n" : "login afvist\n";
PHP
