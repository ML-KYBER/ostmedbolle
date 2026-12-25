<?php
declare(strict_types=1);

require dirname(__DIR__, 2) . '/studio/app/webauthn.php';

const FLAGGED = [
    T_EVAL,
    T_GLOBAL,
    T_ECHO,
    T_PRINT,
    T_INLINE_HTML,
    T_EXIT,
    T_OPEN_TAG_WITH_ECHO,
    T_HALT_COMPILER,
    T_COMMENT,
    T_DOLLAR_OPEN_CURLY_BRACES,
    T_STATIC,
    T_GOTO,
];
const SUPERGLOBALS = ['$GLOBALS', '$http_response_header'];
const NOT_A_CALL = [T_FUNCTION, T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR, T_DOUBLE_COLON];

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
        return '[' . implode(', ', array_map(run_diagnostic(...), $value)) . ']';
    }
    return json_encode(
        $value,
        JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
    );
}

/**
 * What a source file calls and includes, and what it should not hold.
 *
 * @return array{calls: list<string>, classes: list<string>, flags: list<string>, includes: list<string>}
 */
function run_source(string $path): array
{
    $tokens = array_values(
        array_filter(
            PhpToken::tokenize((string) file_get_contents($path)),
            static fn(PhpToken $token): bool => !$token->is(T_WHITESPACE),
        ),
    );
    $calls = [];
    $classes = [];
    $flags = [];
    $includes = [];
    foreach ($tokens as $i => $token) {
        $before = $tokens[$i - 1] ?? null;
        $after = $tokens[$i + 1] ?? null;
        $flag = source_flag($token, $after);
        if ($flag !== null) {
            $flags[] = $flag;
        } elseif ($token->is([T_INCLUDE, T_INCLUDE_ONCE, T_REQUIRE, T_REQUIRE_ONCE])) {
            $includes[] = source_statement($tokens, $i);
        } elseif ($after?->text === '(' && $token->is([T_STRING, T_NAME_FULLY_QUALIFIED])) {
            $name = ltrim($token->text, '\\');
            if ($before?->is(T_NEW)) {
                $classes[] = $name;
            } elseif (!$before?->is(NOT_A_CALL)) {
                $calls[] = $name;
            }
        }
    }
    return [
        'calls' => array_values(array_unique($calls)),
        'classes' => array_values(array_unique($classes)),
        'flags' => $flags,
        'includes' => $includes,
    ];
}

function source_flag(PhpToken $token, ?PhpToken $after): ?string
{
    if ($token->is(FLAGGED) || $token->text === '`' || ($token->text === '$' && $after !== null)) {
        return $token->getTokenName() . ':' . trim($token->text);
    }
    if (!$token->is(T_VARIABLE)) {
        return null;
    }
    if (str_starts_with($token->text, '$_') || in_array($token->text, SUPERGLOBALS, true)) {
        return 'superglobal:' . $token->text;
    }
    return $after?->text === '(' ? 'variable-call:' . $token->text : null;
}

/** @param list<PhpToken> $tokens */
function source_statement(array $tokens, int $start): string
{
    $words = [];
    for ($i = $start; isset($tokens[$i]) && $tokens[$i]->text !== ';'; $i++) {
        $words[] = $tokens[$i]->text;
    }
    return implode(' ', $words);
}

/**
 * @param Row $result
 * @return Row
 */
function run_result(array $result): array
{
    foreach ($result as $key => $value) {
        if (is_string($value)) {
            $result[$key] = run_b64u($value);
        }
    }
    return $result;
}

/**
 * @param Row $case
 * @return Row
 */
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
        default => throw new UnexpectedValueException('fn'),
    };
}

$input = json_decode((string) stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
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
