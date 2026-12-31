<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/data-export.php';
require_once dirname(__DIR__) . '/members.php';

$bodyType = static function (array $body): string {
    $type = $body['type'] ?? null;
    if ($type !== 'sted' && $type !== 'besoeg') {
        invalid_field('type');
    }
    return $type;
};

$bodyId = static function (array $body, string $field): string {
    $id = $body[$field] ?? null;
    return is_row_id($id) ? $id : invalid_field($field);
};

$bodyRevision = static function (array $body): int {
    $revision = $body['rev'] ?? null;
    return is_int($revision) ? $revision : invalid_field('rev');
};

$bodyObject = static function (array $body, string $field): array {
    $value = $body[$field] ?? null;
    return is_array($value) ? $value : invalid_field($field);
};

return [
    'hjem' => member_route('GET', null, static function (): array {
        $names = member_names();
        $latest = db_row('SELECT nr, tid FROM udgivelse ORDER BY nr DESC LIMIT 1');
        $log = array_map(
            static fn(array $line): array => [
                'nr' => $line['nr'],
                'tid' => $line['tid'],
                'navn' => $line['medlem'] === null ? null : $names[$line['medlem']] ?? null,
                'art' => $line['art'],
                'tekst' => $line['tekst'],
                'kaede' => substr($line['kaede'], 0, 12),
            ],
            log_lines(null, 5),
        );
        return [
            'tal' => data_summary(),
            'venter' => pending_count(),
            'udgivet' => $latest === null ? null : ['nr' => $latest['nr'], 'tid' => $latest['tid']],
            'log' => $log,
        ];
    }),
    'steder' => member_route('GET', null, static fn(): array => ['steder' => place_list()]),
    'sted' => member_route('GET', null, static function (): array {
        $place = place_get((string) param('id'));
        if ($place === null) {
            fail(404, 'mangler');
        }
        return ['sted' => $place];
    }),
    'besoeg' => member_route('GET', null, static function (): array {
        $place = place_of_visit((string) param('id'));
        if ($place === null) {
            fail(404, 'mangler');
        }
        return ['sted' => $place];
    }),
    'ostetyper' => member_route('GET', null, static fn(): array => ['navne' => cheese_names()]),
    'sted-gem' => stepup_route(
        STEPUP_CONTENT,
        null,
        static fn(array $body, array $session): array => place_save(
            $bodyObject($body, 'sted'),
            $session['medlem'],
        ),
    ),
    'besoeg-gem' => stepup_route(
        STEPUP_CONTENT,
        null,
        static fn(array $body, array $session): array => visit_save(
            $bodyId($body, 'sted'),
            $bodyObject($body, 'besoeg'),
            $session['medlem'],
        ),
    ),
    'skjul' => stepup_route(STEPUP_CONTENT, null, static function (
        array $body,
        array $session,
    ) use ($bodyType, $bodyId, $bodyRevision): array {
        return set_hidden(
            $bodyType($body),
            $bodyId($body, 'id'),
            $bodyRevision($body),
            clean_flag($body['skjult'] ?? null, 'skjult') === 1,
            $session['medlem'],
        );
    }),
    'slet' => stepup_route(STEPUP_CONTENT, null, static function (array $body, array $session) use (
        $bodyType,
        $bodyId,
        $bodyRevision,
    ): array {
        $change = trash(
            $bodyType($body),
            $bodyId($body, 'id'),
            $bodyRevision($body),
            $session['medlem'],
        );
        return ['aendring' => $change['aendring']];
    }),
    'gendan' => stepup_route(
        STEPUP_CONTENT,
        null,
        static fn(array $body, array $session): array => restore(
            $bodyType($body),
            $bodyId($body, 'id'),
            $session['medlem'],
        ),
    ),
    'papirkurv' => member_route('GET', null, static fn(): array => ['ting' => bin_list()]),
    'fortryd' => stepup_route(STEPUP_CONTENT, null, static function (
        array $body,
        array $session,
    ) use ($bodyId): array {
        undo($bodyId($body, 'aendring'), $session['medlem']);
        return [];
    }),
    'eksport' => member_route('GET', ['eksport', 60, 600], static function (): array {
        $format = param('format');
        if ($format !== 'csv' && $format !== 'json') {
            invalid_field('format');
        }
        $name = 'bmo-anmeldelser-' . date('Y-m-d', now()) . '.' . $format;
        return ['navn' => $name, 'indhold' => $format === 'csv' ? export_csv() : export_json()];
    }),
];
