<?php
declare(strict_types=1);

return [
    'logbog' => static function (array $in): array {
        [$member] = make_member('Test A');
        $outside = throws(static fn() => log_append('ret', null, []));
        $unknown = throws(static fn() => tx(static fn() => log_append('hemmelig', null, [])));
        tx(static function () use ($member): void {
            for ($i = 1; $i <= 50; $i++) {
                log_append($i % 2 === 0 ? 'ret' : 'ind', $i % 3 === 0 ? null : $member, [
                    'sted' => 'Testbageriet ' . $i,
                    'antal' => $i,
                ]);
            }
        });
        $last = db_value('SELECT kaede FROM logbog WHERE nr = 50');
        return [
            'uden_tx_afvist' => $outside,
            'ukendt_afvist' => $unknown,
            'hel' => log_verify(),
            'hoved' => log_head() === $last,
            'seneste' => array_map(
                static fn(array $line): array => [$line['nr'], $line['tekst']['antal'] ?? null],
                log_lines(null, 3),
            ),
            'foer' => count(log_lines(46, 100)),
            'tekst' => tamper_log(
                static fn() => db_run('UPDATE logbog SET tekst = ? WHERE nr = 25', [
                    seal('logbog', 'tekst', '25', json_encode(['sted' => 'Andet'])),
                ]),
            ),
            'felt' => tamper_log(
                static fn() => db_run('UPDATE logbog SET tid = tid + 1 WHERE nr = 30'),
            ),
            'art' => tamper_log(
                static fn() => db_run("UPDATE logbog SET art = 'slet' WHERE nr = 31"),
            ),
            'medlem' => tamper_log(
                static fn() => db_run('UPDATE logbog SET medlem = NULL WHERE nr = 32'),
            ),
            'fjernet' => tamper_log(static fn() => db_run('DELETE FROM logbog WHERE nr = 20')),
            'byttet' => tamper_log(static function (): void {
                db_run('UPDATE logbog SET nr = -1 WHERE nr = 10');
                db_run('UPDATE logbog SET nr = 10 WHERE nr = 11');
                db_run('UPDATE logbog SET nr = 11 WHERE nr = -1');
            }),
            'sidste' => tamper_log(static fn() => db_run('DELETE FROM logbog WHERE nr = 50')),
            'efter' => log_verify(),
        ];
    },
    'logbog-tom' => static function (array $in): array {
        $fresh = log_verify();
        tx(static function (): void {
            for ($i = 1; $i <= 5; $i++) {
                log_append('ret', null, ['nr' => $i]);
            }
        });
        $five = log_verify();
        tx(static function (): void {
            db_run('DELETE FROM logbog');
            db_run("DELETE FROM meta WHERE k = 'logbog'");
        });
        return ['ny' => $fresh, 'fem' => $five, 'tom' => log_verify()];
    },
    'afvist-loft' => static function (array $in): array {
        $numbers = [];
        for ($i = 0; $i < $in['antal']; $i++) {
            $numbers[] = tx(
                static fn() => log_append('afvist', null, ['grund' => 'test', 'i' => $i]),
            );
        }
        return [
            'linjer' => db_int("SELECT COUNT(*) FROM logbog WHERE art = 'afvist'"),
            'tomme' => count(array_filter($numbers, static fn(int $nr): bool => $nr === 0)),
            'sidste' => log_lines(null, 1)[0]['tekst'] ?? null,
            'hel' => log_verify()['hel'],
        ];
    },
    'afvist-medlem' => static function (array $in): array {
        [$member] = make_member('Test A');
        $anonymous = [];
        for ($i = 0; $i < 62; $i++) {
            $anonymous[] = tx(
                static fn() => log_append('afvist', null, ['grund' => 'test', 'i' => $i]),
            );
        }
        $own = [];
        for ($i = 0; $i < 62; $i++) {
            $own[] = tx(static fn() => log_append('afvist', $member, ['grund' => 'signatur']));
        }
        $lines = log_lines(null, 2);
        return [
            'anonymeTomme' => count(
                array_filter($anonymous, static fn(int $nr): bool => $nr === 0),
            ),
            'foerste' => $own[0] > 0,
            'egneTomme' => count(array_filter($own, static fn(int $nr): bool => $nr === 0)),
            'loft' => $lines[0]['tekst']['grund'] ?? null,
            'loftMedlem' => $lines[0]['medlem'] === $member,
            'hel' => log_verify()['hel'],
        ];
    },
];
