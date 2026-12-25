<?php
declare(strict_types=1);

require_once __DIR__ . '/cbor.php';

final class WebAuthnError extends RuntimeException {}

/**
 * @param array<string, mixed> $response
 * @return Registration
 */
function webauthn_verify_registration(
    array $response,
    string $challenge,
    string $origin,
    string $rpId,
): array {
    webauthn_require_inputs($challenge, $origin, $rpId);
    $credentialId = webauthn_credential_id($response);
    $clientDataJson = webauthn_response_bytes($response, 'clientDataJSON');
    $attestationObject = webauthn_response_bytes($response, 'attestationObject');
    webauthn_check_client_data($clientDataJson, 'webauthn.create', $challenge, $origin);
    $auth = webauthn_parse_auth_data(webauthn_attested_auth_data($attestationObject), $rpId);
    $credential = $auth['credential'] ?? throw new WebAuthnError('at');
    if (!hash_equals($credential['id'], $credentialId)) {
        throw new WebAuthnError('id');
    }
    $key = webauthn_key($credential['key']);
    return [
        'credentialId' => $credentialId,
        'publicKey' => $credential['publicKey'],
        'alg' => $key['alg'],
        'counter' => $auth['counter'],
        'backupEligible' => $auth['backupEligible'],
        'backupState' => $auth['backupState'],
        'aaguid' => $credential['aaguid'],
    ];
}

/**
 * @param array<string, mixed> $response
 * @return array{credentialId: string, userHandle: string, counter: int, backupEligible: bool, backupState: bool}
 */
function webauthn_verify_assertion(
    array $response,
    string $challenge,
    string $origin,
    string $rpId,
    string $publicKey,
    int $alg,
    int $storedCount,
): array {
    webauthn_require_inputs($challenge, $origin, $rpId);
    $credentialId = webauthn_credential_id($response);
    $clientDataJson = webauthn_response_bytes($response, 'clientDataJSON');
    $authData = webauthn_response_bytes($response, 'authenticatorData');
    $signature = webauthn_response_bytes($response, 'signature');
    $userHandle = webauthn_user_handle($response);
    webauthn_check_client_data($clientDataJson, 'webauthn.get', $challenge, $origin);
    $auth = webauthn_parse_auth_data($authData, $rpId);
    if ($auth['credential'] !== null) {
        throw new WebAuthnError('at');
    }
    $key = webauthn_stored_key($publicKey, $alg);
    $signed = $authData . hash('sha256', $clientDataJson, true);
    if (!webauthn_signature_valid($key, $signed, $signature)) {
        throw new WebAuthnError('signatur');
    }
    if (($storedCount > 0 || $auth['counter'] > 0) && $auth['counter'] <= $storedCount) {
        throw new WebAuthnError('klon');
    }
    return [
        'credentialId' => $credentialId,
        'userHandle' => $userHandle,
        'counter' => $auth['counter'],
        'backupEligible' => $auth['backupEligible'],
        'backupState' => $auth['backupState'],
    ];
}

/** @param array<string, mixed> $response */
function webauthn_client_challenge(array $response): string
{
    $fields = webauthn_client_data(webauthn_response_bytes($response, 'clientDataJSON'));
    return webauthn_b64u($fields['challenge'], 'udfordring');
}

function webauthn_require_inputs(string $challenge, string $origin, string $rpId): void
{
    if (strlen($challenge) < 16) {
        throw new WebAuthnError('udfordring');
    }
    if ($origin === '') {
        throw new WebAuthnError('oprindelse');
    }
    if ($rpId === '') {
        throw new WebAuthnError('rpid');
    }
}

function webauthn_b64u(mixed $text, string $code): string
{
    if (
        !is_string($text) ||
        preg_match('/^[A-Za-z0-9_-]*$/', $text) !== 1 ||
        strlen($text) % 4 === 1
    ) {
        throw new WebAuthnError($code);
    }
    $bytes = base64_decode(strtr($text, '-_', '+/'), true);
    if ($bytes === false || rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=') !== $text) {
        throw new WebAuthnError($code);
    }
    return $bytes;
}

/**
 * @param array<string, mixed> $response
 * @return array<mixed>
 */
function webauthn_inner(array $response): array
{
    $inner = $response['response'] ?? null;
    if (!is_array($inner)) {
        throw new WebAuthnError('format');
    }
    return $inner;
}

/** @param array<string, mixed> $response */
function webauthn_response_bytes(array $response, string $name): string
{
    return webauthn_b64u(webauthn_inner($response)[$name] ?? null, 'format');
}

/** @param array<string, mixed> $response */
function webauthn_credential_id(array $response): string
{
    if (($response['type'] ?? null) !== 'public-key') {
        throw new WebAuthnError('format');
    }
    $rawId = $response['rawId'] ?? null;
    if (!is_string($rawId) || ($response['id'] ?? null) !== $rawId) {
        throw new WebAuthnError('id');
    }
    $id = webauthn_b64u($rawId, 'id');
    if (strlen($id) < 16 || strlen($id) > 1023) {
        throw new WebAuthnError('id');
    }
    return $id;
}

/** @param array<string, mixed> $response */
function webauthn_user_handle(array $response): string
{
    $handle = webauthn_b64u(webauthn_inner($response)['userHandle'] ?? null, 'haandtag');
    if ($handle === '' || strlen($handle) > 64) {
        throw new WebAuthnError('haandtag');
    }
    return $handle;
}

/** @return array<string, mixed> */
function webauthn_client_data(string $json): array
{
    if (preg_match('//u', $json) !== 1) {
        throw new WebAuthnError('klientdata');
    }
    try {
        $data = json_decode($json, false, 8, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new WebAuthnError('klientdata');
    }
    if (!($data instanceof stdClass)) {
        throw new WebAuthnError('klientdata');
    }
    $fields = get_object_vars($data);
    foreach (['type', 'challenge', 'origin'] as $name) {
        if (!is_string($fields[$name] ?? null)) {
            throw new WebAuthnError('klientdata');
        }
    }
    return $fields;
}

function webauthn_check_client_data(
    string $json,
    string $type,
    string $challenge,
    string $origin,
): void {
    $fields = webauthn_client_data($json);
    if ($fields['type'] !== $type) {
        throw new WebAuthnError('slags');
    }
    if (!hash_equals($challenge, webauthn_b64u($fields['challenge'], 'udfordring'))) {
        throw new WebAuthnError('udfordring');
    }
    if ($fields['origin'] !== $origin) {
        throw new WebAuthnError('oprindelse');
    }
    if (array_key_exists('crossOrigin', $fields) && $fields['crossOrigin'] !== false) {
        throw new WebAuthnError($fields['crossOrigin'] === true ? 'kryds' : 'klientdata');
    }
    if (array_key_exists('topOrigin', $fields)) {
        throw new WebAuthnError('kryds');
    }
}

function webauthn_cbor_item(string $data, int &$pos): mixed
{
    try {
        return cbor_decode_item($data, $pos);
    } catch (CborError $error) {
        throw new WebAuthnError($error->getMessage() === 'end' ? 'data' : 'cbor');
    }
}

function webauthn_attested_auth_data(string $attestationObject): string
{
    try {
        $object = cbor_decode($attestationObject);
    } catch (CborError) {
        throw new WebAuthnError('cbor');
    }
    if (!($object instanceof CborMap)) {
        throw new WebAuthnError('format');
    }
    $entries = $object->entries;
    $names = array_keys($entries);
    sort($names, SORT_STRING);
    if (
        $names !== ['attStmt', 'authData', 'fmt'] ||
        !is_string($entries['fmt']) ||
        !($entries['attStmt'] instanceof CborMap) ||
        !($entries['authData'] instanceof CborBytes)
    ) {
        throw new WebAuthnError('format');
    }
    return $entries['authData']->value;
}

/** @return array{counter: int, backupEligible: bool, backupState: bool, credential: AttestedCredential|null} */
function webauthn_parse_auth_data(string $data, string $rpId): array
{
    if (strlen($data) < 37 || strlen($data) > 16384) {
        throw new WebAuthnError('data');
    }
    if (!hash_equals(hash('sha256', $rpId, true), substr($data, 0, 32))) {
        throw new WebAuthnError('rpid');
    }
    $flags = ord($data[32]);
    if (($flags & 0x01) === 0) {
        throw new WebAuthnError('up');
    }
    if (($flags & 0x04) === 0) {
        throw new WebAuthnError('uv');
    }
    if (($flags & 0x18) === 0x10) {
        throw new WebAuthnError('data');
    }
    $pos = 37;
    $credential = ($flags & 0x40) !== 0 ? webauthn_attested_credential($data, $pos) : null;
    if (($flags & 0x80) !== 0) {
        if ($pos >= strlen($data) || !(webauthn_cbor_item($data, $pos) instanceof CborMap)) {
            throw new WebAuthnError('ed');
        }
    }
    if ($pos !== strlen($data)) {
        throw new WebAuthnError('data');
    }
    return [
        'counter' => cbor_number(substr($data, 33, 4)),
        'backupEligible' => ($flags & 0x08) !== 0,
        'backupState' => ($flags & 0x10) !== 0,
        'credential' => $credential,
    ];
}

/** @return AttestedCredential */
function webauthn_attested_credential(string $data, int &$pos): array
{
    if (strlen($data) - $pos < 18) {
        throw new WebAuthnError('data');
    }
    $aaguid = substr($data, $pos, 16);
    $length = cbor_number(substr($data, $pos + 16, 2));
    $pos += 18;
    if ($length < 16 || $length > 1023) {
        throw new WebAuthnError('id');
    }
    if (strlen($data) - $pos < $length) {
        throw new WebAuthnError('data');
    }
    $id = substr($data, $pos, $length);
    $pos += $length;
    $start = $pos;
    $key = webauthn_cbor_item($data, $pos);
    if (!($key instanceof CborMap)) {
        throw new WebAuthnError('noegle');
    }
    return [
        'aaguid' => $aaguid,
        'id' => $id,
        'publicKey' => substr($data, $start, $pos - $start),
        'key' => $key,
    ];
}

/** @return CoseKey */
function webauthn_stored_key(string $publicKey, int $alg): array
{
    if (!in_array($alg, [-7, -8, -257], true)) {
        throw new WebAuthnError('alg');
    }
    try {
        $map = cbor_decode($publicKey);
    } catch (CborError) {
        throw new WebAuthnError('cbor');
    }
    if (!($map instanceof CborMap)) {
        throw new WebAuthnError('noegle');
    }
    $key = webauthn_key($map);
    if ($key['alg'] !== $alg) {
        throw new WebAuthnError('alg');
    }
    return $key;
}

/** @param CoseKey $key */
function webauthn_signature_valid(array $key, string $message, string $signature): bool
{
    if ($key['alg'] === -8) {
        return strlen($signature) === SODIUM_CRYPTO_SIGN_BYTES &&
            sodium_crypto_sign_verify_detached($signature, $message, $key['key']);
    }
    return $signature !== '' &&
        openssl_verify($message, $signature, $key['key'], OPENSSL_ALGO_SHA256) === 1;
}

/** @return CoseKey */
function webauthn_key(CborMap $map): array
{
    try {
        return cose_key($map);
    } catch (CoseError $error) {
        throw new WebAuthnError($error->getMessage());
    }
}
