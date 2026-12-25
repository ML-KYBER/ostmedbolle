<?php
declare(strict_types=1);

require dirname(__DIR__, 2) . '/studio/app/webauthn.php';

function run_b64u(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function run_b64u_decode(string $text): string
{
    $bytes = base64_decode(strtr($text, '-_', '+/'), true);
    if ($bytes === false) {
        throw new InvalidArgumentException('test input');
    }
    return $bytes;
}

function run_diagnostic(mixed $value): string
{
    if ($value instanceof CborBytes) {
        return "h'" . bin2hex($value->value) . "'";
    }
    if ($value instanceof CborMap) {
        $parts = [];
        foreach ($value->entries as $key => $item) {
            $parts[] = run_diagnostic($key) . ': ' . run_diagnostic($item);
        }
        return '{' . implode(', ', $parts) . '}';
    }
    if (is_array($value)) {
        return '[' . implode(', ', array_map('run_diagnostic', $value)) . ']';
    }
    if (is_string($value)) {
        return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    return json_encode($value);
}

function run_source(string $path): array
{
    $tokens = token_get_all(file_get_contents($path));
    $calls = [];
    $classes = [];
    $flags = [];
    $includes = [];
    $significant = array_values(
        array_filter($tokens, fn($t) => !is_array($t) || $t[0] !== T_WHITESPACE),
    );
    foreach ($significant as $i => $token) {
        $kind = is_array($token) ? $token[0] : $token;
        $text = is_array($token) ? $token[1] : $token;
        $before = $significant[$i - 1] ?? null;
        $beforeKind = is_array($before) ? $before[0] : $before;
        $after = $significant[$i + 1] ?? null;
        if (in_array($kind, [T_INCLUDE, T_INCLUDE_ONCE, T_REQUIRE, T_REQUIRE_ONCE], true)) {
            $line = '';
            for ($j = $i; $j < count($significant) && $significant[$j] !== ';'; $j++) {
                $line .= is_array($significant[$j]) ? $significant[$j][1] : $significant[$j];
                $line .= ' ';
            }
            $includes[] = trim($line);
            continue;
        }
        $flagged = [
            T_EVAL,
            T_GLOBAL,
            T_ECHO,
            T_PRINT,
            T_INLINE_HTML,
            T_EXIT,
            T_OPEN_TAG_WITH_ECHO,
            T_HALT_COMPILER,
            T_COMMENT,
            T_DOC_COMMENT,
            T_DOLLAR_OPEN_CURLY_BRACES,
            T_STATIC,
            T_GOTO,
        ];
        if (
            in_array($kind, $flagged, true) ||
            $text === '`' ||
            ($text === '$' && $after !== null)
        ) {
            $flags[] = token_name(is_int($kind) ? $kind : 0) . ':' . trim($text);
            continue;
        }
        if (
            $kind === T_VARIABLE &&
            (str_starts_with($text, '$_') ||
                $text === '$GLOBALS' ||
                $text === '$http_response_header')
        ) {
            $flags[] = 'superglobal:' . $text;
            continue;
        }
        if ($kind === T_VARIABLE && $after === '(') {
            $flags[] = 'variable-call:' . $text;
            continue;
        }
        if (!in_array($kind, [T_STRING, T_NAME_FULLY_QUALIFIED], true) || $after !== '(') {
            continue;
        }
        if ($beforeKind === T_FUNCTION) {
            continue;
        }
        if (
            in_array(
                $beforeKind,
                [T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR, T_DOUBLE_COLON],
                true,
            )
        ) {
            continue;
        }
        if ($beforeKind === T_NEW) {
            $classes[] = ltrim($text, '\\');
            continue;
        }
        $calls[] = ltrim($text, '\\');
    }
    return [
        'calls' => array_values(array_unique($calls)),
        'classes' => array_values(array_unique($classes)),
        'flags' => $flags,
        'includes' => $includes,
    ];
}

function run_result(array $result): array
{
    foreach ($result as $key => $value) {
        if (is_string($value)) {
            $result[$key] = run_b64u($value);
        }
    }
    return $result;
}

function run_case(array $case): array
{
    return match ($case['fn']) {
        'registration' => run_result(
            webauthn_verify_registration(
                $case['response'],
                run_b64u_decode($case['challenge']),
                $case['origin'],
                $case['rpId'],
            ),
        ),
        'assertion' => run_result(
            webauthn_verify_assertion(
                $case['response'],
                run_b64u_decode($case['challenge']),
                $case['origin'],
                $case['rpId'],
                run_b64u_decode($case['publicKey']),
                $case['alg'],
                $case['storedCount'],
            ),
        ),
        'challenge' => ['challenge' => run_b64u(webauthn_client_challenge($case['response']))],
        'cbor' => ['diagnostic' => run_diagnostic(cbor_decode(run_b64u_decode($case['bytes'])))],
        'source' => run_source(dirname(__DIR__, 2) . '/studio/app/' . basename($case['file'])),
    };
}

$input = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$verdicts = [];
foreach ($input['cases'] as $case) {
    try {
        $verdicts[] = ['name' => $case['name'], 'ok' => true, 'result' => run_case($case)];
    } catch (WebAuthnError | CborError | CoseError $error) {
        $verdicts[] = [
            'name' => $case['name'],
            'ok' => false,
            'code' => $error->getMessage(),
            'class' => $error::class,
        ];
    } catch (Throwable $error) {
        $verdicts[] = [
            'name' => $case['name'],
            'ok' => false,
            'code' => 'crash',
            'class' => $error::class,
        ];
    }
}
echo json_encode($verdicts, JSON_UNESCAPED_SLASHES), "\n";
