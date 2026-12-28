<?php
declare(strict_types=1);

const LOG_KINDS = [
    'opret',
    'ind',
    'ud',
    'trin',
    'afvist',
    'invit',
    'fjern',
    'ret',
    'skjul',
    'vis',
    'slet',
    'gendan',
    'ryd',
    'fortryd',
    'udgiv',
    'noegle',
    'backup',
    'import',
];
const LOG_REFUSALS_PER_HOUR = 60;

function log_message(
    string $previous,
    int $nr,
    int $time,
    ?string $member,
    string $kind,
    string $text,
): string {
    return $previous .
        pack('J', $nr) .
        pack('J', $time) .
        pack('N', strlen($member ?? '')) .
        ($member ?? '') .
        pack('N', strlen($kind)) .
        $kind .
        pack('N', strlen($text)) .
        $text;
}

function log_link(
    string $previous,
    int $nr,
    int $time,
    ?string $member,
    string $kind,
    string $text,
): string {
    return bin2hex(
        sodium_crypto_generichash(
            log_message($previous, $nr, $time, $member, $kind, $text),
            subkey(3),
            32,
        ),
    );
}

function log_open_link(
    string $previous,
    int $nr,
    int $time,
    ?string $member,
    string $kind,
    string $text,
): string {
    return bin2hex(
        sodium_crypto_generichash(
            log_message($previous, $nr, $time, $member, $kind, $text),
            '',
            32,
        ),
    );
}

/** @param array<string, mixed> $detail */
function log_append(string $kind, ?string $member, array $detail): int
{
    if (!in_tx()) {
        throw new LogicException('logbog');
    }
    if (!in_array($kind, LOG_KINDS, true)) {
        throw new InvalidArgumentException('logbog');
    }
    if ($kind === 'afvist') {
        $count = limit_tally(
            'logbog-afvist',
            $member === null ? 'alle' : 'medlem|' . $member,
            3600,
        )[0];
        if ($count > LOG_REFUSALS_PER_HOUR + 1) {
            return 0;
        }
        if ($count === LOG_REFUSALS_PER_HOUR + 1) {
            $detail = ['grund' => 'loft', 'loft' => LOG_REFUSALS_PER_HOUR];
        }
    }
    // The open link has no key, so without the salt a guess at the text could be tried against it.
    $text = json_exact($detail + ['salt' => b64u(random_bytes(16))]);
    $last = db_row('SELECT nr, kaede, aaben FROM logbog ORDER BY nr DESC LIMIT 1');
    $nr = $last === null ? 1 : $last['nr'] + 1;
    $previous = $last === null ? str_repeat("\0", 32) : sodium_hex2bin($last['kaede']);
    $previousOpen = $last === null ? str_repeat("\0", 32) : sodium_hex2bin((string) $last['aaben']);
    $time = now();
    $chain = log_link($previous, $nr, $time, $member, $kind, $text);
    $open = log_open_link($previousOpen, $nr, $time, $member, $kind, $text);
    db_run(
        'INSERT INTO logbog (nr, tid, medlem, art, tekst, kaede, aaben) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$nr, $time, $member, $kind, seal('logbog', 'tekst', (string) $nr, $text), $chain, $open],
    );
    log_anchor_save($nr, $chain);
    return $nr;
}

function log_anchor_save(int $nr, string $chain): void
{
    meta_write('logbog', ['nr' => $nr, 'kaede' => $chain]);
}

/** @return array{nr: int, kaede: string}|null */
function log_anchor(): ?array
{
    $anchor = meta_read('logbog');
    if ($anchor === null) {
        return null;
    }
    $nr = $anchor['nr'] ?? null;
    $chain = $anchor['kaede'] ?? null;
    if (!is_int($nr) || !is_string($chain)) {
        throw new RuntimeException('logbog');
    }
    return ['nr' => $nr, 'kaede' => $chain];
}

/** @param Row $row */
function log_text(array $row): ?string
{
    try {
        $text = open_sealed('logbog', 'tekst', (string) $row['nr'], $row['tekst']);
    } catch (Throwable) {
        return null;
    }
    return is_string($text) ? $text : null;
}

/**
 * @param Row $row
 * @return array<string, mixed>|null
 */
function log_detail(array $row): ?array
{
    $text = log_text($row);
    $detail = $text === null ? null : json_decode($text, true, 64);
    return is_array($detail) ? array_diff_key($detail, ['salt' => true]) : null;
}

/** @return array{hel: bool, antal: int, brud: int|null} */
function log_verify(): array
{
    $count = db_int('SELECT COUNT(*) FROM logbog');
    $break = log_first_break();
    return ['hel' => $break === null, 'antal' => $count, 'brud' => $break];
}

/** The number of the first line that does not fit, null when the chain is whole. */
function log_first_break(): ?int
{
    $previous = str_repeat("\0", 32);
    $previousOpen = $previous;
    $expected = 1;
    foreach (
        db_run('SELECT nr, tid, medlem, art, tekst, kaede, aaben FROM logbog ORDER BY nr')
        as $row
    ) {
        $text = $row['nr'] === $expected ? log_text($row) : null;
        if ($text === null || !is_string($row['kaede'])) {
            return $expected;
        }
        $line = [$row['nr'], (int) $row['tid'], $row['medlem'], (string) $row['art'], $text];
        $chain = log_link($previous, ...$line);
        $open = log_open_link($previousOpen, ...$line);
        $openFits = $row['aaben'] === null || hash_equals($open, $row['aaben']);
        if (!hash_equals($chain, $row['kaede']) || !$openFits) {
            return $expected;
        }
        $previous = sodium_hex2bin($chain);
        $previousOpen = sodium_hex2bin($open);
        $expected++;
    }
    return log_anchor_break($expected - 1, bin2hex($previous));
}

/** The anchor holds the number and the link of the last line, so a line cut off the end shows. */
function log_anchor_break(int $last, string $chain): ?int
{
    try {
        $anchor = log_anchor();
    } catch (Throwable) {
        return max(1, $last);
    }
    if ($anchor === null) {
        return $last + 1;
    }
    if ($anchor['nr'] !== $last) {
        return min($anchor['nr'], $last) + 1;
    }
    return hash_equals($anchor['kaede'], $chain) ? null : max(1, $last);
}

function log_head(): string
{
    $chain = db_value('SELECT kaede FROM logbog ORDER BY nr DESC LIMIT 1');
    return is_string($chain) ? $chain : str_repeat('0', 64);
}

function log_open_head(): string
{
    $open = db_value('SELECT aaben FROM logbog ORDER BY nr DESC LIMIT 1');
    return is_string($open) ? $open : str_repeat('0', 64);
}

/** @return list<array{nr: int, tid: int, medlem: string|null, art: string, tekst: array<string, mixed>|null, kaede: string}> */
function log_lines(?int $before, int $count): array
{
    $lines = [];
    $rows = db_rows(
        'SELECT nr, tid, medlem, art, tekst, kaede
         FROM logbog
         WHERE nr < ?
         ORDER BY nr DESC
         LIMIT ?',
        [$before ?? PHP_INT_MAX, max(1, min(100, $count))],
    );
    foreach ($rows as $row) {
        $lines[] = [
            'nr' => $row['nr'],
            'tid' => $row['tid'],
            'medlem' => $row['medlem'],
            'art' => $row['art'],
            'tekst' => log_detail($row),
            'kaede' => $row['kaede'],
        ];
    }
    return $lines;
}

function log_rechain(): void
{
    if (!in_tx()) {
        throw new LogicException('logbog');
    }
    $previous = str_repeat("\0", 32);
    $last = 0;
    foreach (db_rows('SELECT nr, tid, medlem, art, tekst FROM logbog ORDER BY nr') as $row) {
        $text = log_text($row);
        if ($text === null) {
            throw new RuntimeException('logbog');
        }
        $chain = log_link(
            $previous,
            $row['nr'],
            (int) $row['tid'],
            $row['medlem'],
            (string) $row['art'],
            $text,
        );
        db_run('UPDATE logbog SET tekst = ?, kaede = ? WHERE nr = ?', [
            seal('logbog', 'tekst', (string) $row['nr'], $text),
            $chain,
            $row['nr'],
        ]);
        $previous = sodium_hex2bin($chain);
        $last = $row['nr'];
    }
    log_anchor_save($last, bin2hex($previous));
}

function log_anchor_create(): string
{
    return tx(static function (): string {
        if (db_exists('SELECT 1 FROM meta WHERE k = ?', ['logbog'])) {
            return 'findes';
        }
        if (
            db_exists('SELECT 1 FROM logbog LIMIT 1') ||
            db_exists('SELECT 1 FROM medlem LIMIT 1')
        ) {
            return 'brugt';
        }
        log_anchor_save(0, str_repeat('0', 64));
        return 'ny';
    });
}

/**
 * @param array<string, mixed> $detail
 * @param array<string, mixed> $extra
 */
function fail_logged(
    int $status,
    string $code,
    string $reason,
    ?string $member = null,
    array $detail = [],
    array $extra = [],
): never {
    tx(static fn() => log_append('afvist', $member, ['grund' => $reason] + $detail));
    fail($status, $code, $extra);
}
