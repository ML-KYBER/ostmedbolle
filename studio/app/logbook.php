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
    $text = json_encode($detail, SEAL_JSON);
    $last = db_run('SELECT nr, kaede, aaben FROM logbog ORDER BY nr DESC LIMIT 1')->fetch();
    $nr = $last === false ? 1 : $last['nr'] + 1;
    $previous = $last === false ? str_repeat("\0", 32) : hex2bin($last['kaede']);
    $previousOpen = $last === false ? str_repeat("\0", 32) : hex2bin((string) $last['aaben']);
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
    db_run('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', [
        'logbog',
        seal('meta', 'v', 'logbog', ['nr' => $nr, 'kaede' => $chain]),
    ]);
}

function log_anchor(): ?array
{
    $blob = db_run('SELECT v FROM meta WHERE k = ?', ['logbog'])->fetchColumn();
    if ($blob === false) {
        return null;
    }
    $anchor = open_sealed('meta', 'v', 'logbog', $blob);
    if (
        !is_array($anchor) ||
        !is_int($anchor['nr'] ?? null) ||
        !is_string($anchor['kaede'] ?? null)
    ) {
        throw new RuntimeException('logbog');
    }
    return $anchor;
}

function log_text(array $row): ?string
{
    try {
        $text = open_sealed('logbog', 'tekst', (string) $row['nr'], $row['tekst']);
    } catch (Throwable) {
        return null;
    }
    return is_string($text) ? $text : null;
}

function log_verify(): array
{
    $count = (int) db_run('SELECT COUNT(*) FROM logbog')->fetchColumn();
    $broken = static fn(int $nr): array => ['hel' => false, 'antal' => $count, 'brud' => $nr];
    $previous = str_repeat("\0", 32);
    $previousOpen = $previous;
    $expected = 1;
    foreach (
        db_run('SELECT nr, tid, medlem, art, tekst, kaede, aaben FROM logbog ORDER BY nr')
        as $row
    ) {
        if ($row['nr'] !== $expected) {
            return $broken($expected);
        }
        $text = log_text($row);
        if ($text === null || !is_string($row['kaede']) || !is_string($row['aaben'])) {
            return $broken($expected);
        }
        $chain = log_link(
            $previous,
            $row['nr'],
            (int) $row['tid'],
            $row['medlem'],
            (string) $row['art'],
            $text,
        );
        $open = log_open_link(
            $previousOpen,
            $row['nr'],
            (int) $row['tid'],
            $row['medlem'],
            (string) $row['art'],
            $text,
        );
        if (!hash_equals($chain, $row['kaede']) || !hash_equals($open, $row['aaben'])) {
            return $broken($expected);
        }
        $previous = hex2bin($chain);
        $previousOpen = hex2bin($open);
        $expected++;
    }
    $last = $expected - 1;
    try {
        $anchor = log_anchor();
    } catch (Throwable) {
        return $broken(max(1, $last));
    }
    if ($anchor === null) {
        return $broken($last + 1);
    }
    if ($anchor['nr'] !== $last) {
        return $broken(min($anchor['nr'], $last) + 1);
    }
    if (!hash_equals($anchor['kaede'], bin2hex($previous))) {
        return $broken(max(1, $last));
    }
    return ['hel' => true, 'antal' => $count, 'brud' => null];
}

function log_head(): string
{
    $chain = db_run('SELECT kaede FROM logbog ORDER BY nr DESC LIMIT 1')->fetchColumn();
    return is_string($chain) ? $chain : str_repeat('0', 64);
}

function log_open_head(): string
{
    $open = db_run('SELECT aaben FROM logbog ORDER BY nr DESC LIMIT 1')->fetchColumn();
    return is_string($open) ? $open : str_repeat('0', 64);
}

function log_lines(?int $before, int $count): array
{
    $count = max(1, min(100, $count));
    $rows =
        $before === null
            ? db_run(
                'SELECT nr, tid, medlem, art, tekst, kaede FROM logbog ORDER BY nr DESC LIMIT ?',
                [$count],
            )
            : db_run(
                'SELECT nr, tid, medlem, art, tekst, kaede FROM logbog WHERE nr < ? ORDER BY nr DESC LIMIT ?',
                [$before, $count],
            );
    $lines = [];
    foreach ($rows as $row) {
        $text = log_text($row);
        $detail = $text === null ? null : json_decode($text, true, 64);
        $lines[] = [
            'nr' => $row['nr'],
            'tid' => $row['tid'],
            'medlem' => $row['medlem'],
            'art' => $row['art'],
            'tekst' => is_array($detail) ? $detail : null,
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
    foreach (
        db_run('SELECT nr, tid, medlem, art, tekst FROM logbog ORDER BY nr')->fetchAll()
        as $row
    ) {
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
        $previous = hex2bin($chain);
        $last = $row['nr'];
    }
    log_anchor_save($last, bin2hex($previous));
}

function log_anchor_create(): string
{
    return tx(static function (): string {
        if (db_run('SELECT 1 FROM meta WHERE k = ?', ['logbog'])->fetchColumn() !== false) {
            return 'findes';
        }
        if (
            db_run('SELECT 1 FROM logbog LIMIT 1')->fetchColumn() !== false ||
            db_run('SELECT 1 FROM medlem LIMIT 1')->fetchColumn() !== false
        ) {
            return 'brugt';
        }
        log_anchor_save(0, str_repeat('0', 64));
        return 'ny';
    });
}
