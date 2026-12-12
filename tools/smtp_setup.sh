#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

konto=$(python3 - <<'PY'
import json, pathlib, sys
fil = next((f for f in [pathlib.Path('.env')] if f.is_file()), None)
if fil is None:
    sys.exit('.env mangler')
env = {}
for linje in fil.read_text(encoding='utf-8').splitlines():
    if '=' in linje and not linje.lstrip().startswith('#'):
        navn, vaerdi = linje.split('=', 1)
        env[navn.strip()] = vaerdi.strip().strip('"').strip("'")
if not env.get('BMO_SMTP_KODE'):
    sys.exit(f'BMO_SMTP_KODE mangler i {fil}')
print(json.dumps({'bruger': env.get('BMO_SMTP_BRUGER') or 'kontakt@ostmedbolle.dk', 'kode': env['BMO_SMTP_KODE']}))
PY
)

printf '%s' "$konto" | ssh ostmedbolle 'umask 077 && mkdir -p ~/data && cat > ~/data/smtp.json.ny && mv ~/data/smtp.json.ny ~/data/smtp.json'

ssh ostmedbolle php <<'PHP'
<?php
$k = json_decode((string) file_get_contents(getenv('HOME') . '/data/smtp.json'), true);
$c = stream_context_create(['ssl' => ['peer_name' => 'smtp.example.com', 'verify_peer' => true, 'verify_peer_name' => true]]);
$s = @stream_socket_client('tcp://smtp.example.com:587', $nr, $fejl, 10, STREAM_CLIENT_CONNECT, $c);
if ($s === false) {
    exit("ingen forbindelse\n");
}
stream_set_timeout($s, 15);
$svar = function () use ($s): int {
    do {
        $l = fgets($s, 1000);
    } while ($l !== false && strlen($l) > 3 && $l[3] === '-');
    return $l === false ? 0 : (int) substr($l, 0, 3);
};
$sig = fn(string $linje, int $vent): bool => fwrite($s, $linje . "\r\n") !== false && $svar() === $vent;
$ok = $svar() === 220
    && $sig('EHLO ostmedbolle.dk', 250)
    && $sig('STARTTLS', 220)
    && @stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) === true
    && $sig('EHLO ostmedbolle.dk', 250)
    && $sig('AUTH LOGIN', 334)
    && $sig(base64_encode((string) ($k['bruger'] ?? '')), 334)
    && $sig(base64_encode((string) ($k['kode'] ?? '')), 235);
fwrite($s, "QUIT\r\n");
echo $ok ? "login ok, ingen mail sendt\n" : "login afvist\n";
PHP
